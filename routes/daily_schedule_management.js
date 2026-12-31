const express = require('express');
const db = require('../util/db');
const { authenticate, authorize } = require('../middleware/auth');
const { success, error } = require('../util/API-response');

const router = express.Router();
const adminOnly = [authenticate, authorize('admin')];
const validTypes = ['Lecture', 'Practical'];
const validStatuses = ['scheduled', 'completed', 'cancelled'];

async function validateStaff(connection, staffIds) {
    const ids = [...new Set(staffIds.map(Number))];
    if (!ids.length || ids.some(id => !Number.isInteger(id) || id <= 0)) return null;
    const marks = ids.map(() => '?').join(',');
    const [rows] = await connection.execute(
        `SELECT user_id FROM users WHERE user_id IN (${marks}) AND LOWER(role)='staff' AND LOWER(status)='active'`,
        ids
    );
    return rows.length === ids.length ? ids : null;
}

router.get('/', authenticate, async (req, res, next) => {
    try {
        const { date, staffId, courseId } = req.query;
        let sql = `SELECT s.*, c.course_name, m.module_name, u.name AS primary_staff_name,
                   GROUP_CONCAT(DISTINCT a.staff_id) AS assigned_staff_ids
                   FROM schedules s
                   JOIN courses c ON c.course_id=s.course_id
                   JOIN modules m ON m.module_id=s.module_id
                   LEFT JOIN users u ON u.user_id=s.staff_id
                   LEFT JOIN schedule_assignments a ON a.schedule_id=s.schedule_id`;
        const where = [], params = [];
        if (date) { where.push('s.schedule_date=?'); params.push(date); }
        if (courseId) { where.push('s.course_id=?'); params.push(courseId); }
        if (staffId) { where.push('EXISTS (SELECT 1 FROM schedule_assignments x WHERE x.schedule_id=s.schedule_id AND x.staff_id=?)'); params.push(staffId); }
        if (where.length) sql += ' WHERE ' + where.join(' AND ');
        sql += ' GROUP BY s.schedule_id ORDER BY s.schedule_date, s.start_time';
        const [rows] = await db.execute(sql, params);
        res.json(success(rows));
    } catch (err) { next(err); }
});

router.get('/my', authenticate, authorize('staff'), async (req, res, next) => {
    try {
        const staffId = req.user.id;

        const sql = `
            SELECT 
                s.*,
                c.course_name,
                m.module_name
            FROM schedules s
            JOIN schedule_assignments a
                ON s.schedule_id = a.schedule_id
            JOIN courses c
                ON s.course_id = c.course_id
            JOIN modules m
                ON s.module_id = m.module_id
            WHERE a.staff_id = ?
            ORDER BY s.schedule_date, s.start_time
        `;

        const [rows] = await db.execute(sql, [staffId]);

        res.json(success(rows));

    } catch (err) {
        next(err);
    }
});

router.get('/:scheduleId', authenticate, async (req, res, next) => {
    try {
        const [rows] = await db.execute('SELECT * FROM schedules WHERE schedule_id=?', [req.params.scheduleId]);
        if (!rows.length) return res.status(404).json(error('Schedule not found'));
        const [staff] = await db.execute(
            `SELECT u.user_id, u.name, u.email FROM schedule_assignments a
             JOIN users u ON u.user_id=a.staff_id WHERE a.schedule_id=?`,
            [req.params.scheduleId]
        );
        res.json(success({ ...rows[0], assigned_staff: staff }));
    } catch (err) { next(err); }
});

router.post('/', ...adminOnly, async (req, res, next) => {
    const connection = await db.getConnection();
    try {
        const { course_id, module_id, schedule_date, start_time, end_time, session_type, topic, staff_ids, status } = req.body || {};
        if (![course_id, module_id, schedule_date, start_time, end_time, session_type, topic].every(Boolean) ||
            !Array.isArray(staff_ids) || !staff_ids.length) {
            return res.status(400).json(error('All schedule fields and at least one staff_ids entry are required'));
        }
        if (!validTypes.includes(session_type)) return res.status(400).json(error('session_type must be Lecture or Practical'));
        if (end_time <= start_time) return res.status(400).json(error('end_time must be later than start_time'));
        if (status && !validStatuses.includes(status)) return res.status(400).json(error('Invalid schedule status'));

        await connection.beginTransaction();
        const ids = await validateStaff(connection, staff_ids);
        if (!ids) { await connection.rollback(); return res.status(400).json(error('One or more staff members are invalid or inactive')); }

        const [moduleRows] = await connection.execute(
            'SELECT module_id FROM modules WHERE module_id=? AND course_id=?',
            [module_id, course_id]
        );
        if (!moduleRows.length) { await connection.rollback(); return res.status(400).json(error('Module does not belong to the selected course')); }

        const marks = ids.map(() => '?').join(',');
        const [conflicts] = await connection.execute(
            `SELECT DISTINCT a.staff_id FROM schedule_assignments a
             JOIN schedules s ON s.schedule_id=a.schedule_id
             WHERE a.staff_id IN (${marks}) AND s.schedule_date=?
             AND s.status <> 'cancelled' AND s.start_time < ? AND s.end_time > ?`,
            [...ids, schedule_date, end_time, start_time]
        );
        if (conflicts.length) {
            await connection.rollback();
            return res.status(409).json(error('A staff member already has an overlapping schedule', conflicts.map(x => x.staff_id)));
        }

        const [result] = await connection.execute(
            `INSERT INTO schedules
             (course_id,module_id,staff_id,schedule_date,start_time,end_time,session_type,topic,status,created_by)
             VALUES (?,?,?,?,?,?,?,?,?,?)`,
            [course_id, module_id, ids[0], schedule_date, start_time, end_time, session_type, topic, status || 'scheduled', req.user.id]
        );
        for (const staffId of ids) {
            await connection.execute('INSERT INTO schedule_assignments (schedule_id,staff_id) VALUES (?,?)', [result.insertId, staffId]);
        }
        await connection.commit();
        res.status(201).json(success({ schedule_id: result.insertId, assigned_staff: ids }, 'Schedule created'));
    } catch (err) { await connection.rollback(); next(err); }
    finally { connection.release(); }
});

router.put('/:scheduleId', ...adminOnly, async (req, res, next) => {
    const connection = await db.getConnection();
    try {
        const { course_id, module_id, schedule_date, start_time, end_time, session_type, topic, staff_ids, status } = req.body || {};
        if (![course_id, module_id, schedule_date, start_time, end_time, session_type, topic].every(Boolean) ||
            !Array.isArray(staff_ids) || !staff_ids.length) {
            return res.status(400).json(error('All schedule fields and staff_ids are required'));
        }
        if (!validTypes.includes(session_type) || !validStatuses.includes(status || 'scheduled') || end_time <= start_time) {
            return res.status(400).json(error('Invalid session type, status or time range'));
        }
        await connection.beginTransaction();
        const [current] = await connection.execute('SELECT schedule_id FROM schedules WHERE schedule_id=? FOR UPDATE', [req.params.scheduleId]);
        if (!current.length) { await connection.rollback(); return res.status(404).json(error('Schedule not found')); }
        const [logs] = await connection.execute('SELECT log_id FROM teaching_log WHERE schedule_id=?', [req.params.scheduleId]);
        if (logs.length) { await connection.rollback(); return res.status(409).json(error('Cannot edit a schedule after a teaching log has been submitted')); }
        const ids = await validateStaff(connection, staff_ids);
        if (!ids) { await connection.rollback(); return res.status(400).json(error('One or more staff members are invalid or inactive')); }
        const marks = ids.map(() => '?').join(',');
        const [conflicts] = await connection.execute(
            `SELECT DISTINCT a.staff_id FROM schedule_assignments a JOIN schedules s ON s.schedule_id=a.schedule_id
             WHERE a.staff_id IN (${marks}) AND s.schedule_id<>? AND s.schedule_date=?
             AND s.status<>'cancelled' AND s.start_time<? AND s.end_time>?`,
            [...ids, req.params.scheduleId, schedule_date, end_time, start_time]
        );
        if (conflicts.length) { await connection.rollback(); return res.status(409).json(error('Staff schedule conflict', conflicts.map(x => x.staff_id))); }
        await connection.execute(
            `UPDATE schedules SET course_id=?,module_id=?,staff_id=?,schedule_date=?,start_time=?,end_time=?,
             session_type=?,topic=?,status=? WHERE schedule_id=?`,
            [course_id,module_id,ids[0],schedule_date,start_time,end_time,session_type,topic,status || 'scheduled',req.params.scheduleId]
        );
        await connection.execute('DELETE FROM schedule_assignments WHERE schedule_id=?', [req.params.scheduleId]);
        for (const staffId of ids) await connection.execute('INSERT INTO schedule_assignments (schedule_id,staff_id) VALUES (?,?)', [req.params.scheduleId, staffId]);
        await connection.commit();
        res.json(success(null, 'Schedule updated'));
    } catch (err) { await connection.rollback(); next(err); }
    finally { connection.release(); }
});

router.patch('/:scheduleId/status', ...adminOnly, async (req, res, next) => {
    try {
        const { status } = req.body || {};
        if (!validStatuses.includes(status)) return res.status(400).json(error('Invalid schedule status'));
        const [result] = await db.execute('UPDATE schedules SET status=? WHERE schedule_id=?', [status, req.params.scheduleId]);
        if (!result.affectedRows) return res.status(404).json(error('Schedule not found'));
        res.json(success(null, 'Schedule status updated'));
    } catch (err) { next(err); }
});

router.delete('/:scheduleId', ...adminOnly, async (req, res, next) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [logs] = await connection.execute('SELECT log_id FROM teaching_log WHERE schedule_id=?', [req.params.scheduleId]);
        if (logs.length) { await connection.rollback(); return res.status(409).json(error('Cannot delete a schedule with teaching logs')); }
        await connection.execute('DELETE FROM schedule_assignments WHERE schedule_id=?', [req.params.scheduleId]);
        const [result] = await connection.execute('DELETE FROM schedules WHERE schedule_id=?', [req.params.scheduleId]);
        if (!result.affectedRows) { await connection.rollback(); return res.status(404).json(error('Schedule not found')); }
        await connection.commit();
        res.json(success(null, 'Schedule deleted'));
    } catch (err) { await connection.rollback(); next(err); }
    finally { connection.release(); }
});

// GET /daily-schedules/my
// List schedules assigned to logged-in staff

module.exports = router;
