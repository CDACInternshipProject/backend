const express = require('express');
const db = require('../util/db');
const { authenticate, authorize } = require('../middleware/auth');
const { success, error } = require('../util/API-response');

const router = express.Router();
const adminOnly = [authenticate, authorize('admin')];

router.get('/', authenticate, async (req, res, next) => {
    try {
        const [rows] = await db.execute(
            `SELECT m.*, c.course_name FROM modules m
             JOIN courses c ON c.course_id = m.course_id ORDER BY m.module_id`
        );
        res.json(success(rows));
    } catch (err) { next(err); }
});

// Keep these two paths distinct: /course/:courseId and /:moduleId.
router.get('/course/:courseId', authenticate, async (req, res, next) => {
    try {
        const [rows] = await db.execute('SELECT * FROM modules WHERE course_id = ?', [req.params.courseId]);
        res.json(success(rows));
    } catch (err) { next(err); }
});

router.get('/:moduleId', authenticate, async (req, res, next) => {
    try {
        const [rows] = await db.execute('SELECT * FROM modules WHERE module_id = ?', [req.params.moduleId]);
        if (!rows.length) return res.status(404).json(error('Module not found'));
        res.json(success(rows[0]));
    } catch (err) { next(err); }
});

router.post('/', ...adminOnly, async (req, res, next) => {
    try {
        const { module_name, course_id, description, planned_hours, status } = req.body || {};
        if (![module_name, course_id, planned_hours, status].every(v => v !== undefined && v !== '')) {
            return res.status(400).json(error('Required module fields are missing'));
        }
        if (!['Upcoming', 'Ongoing', 'Completed'].includes(status)) {
            return res.status(400).json(error('Invalid module status'));
        }
        const [result] = await db.execute(
            `INSERT INTO modules (module_name, course_id, description, planned_hours, status)
             VALUES (?, ?, ?, ?, ?)`,
            [module_name, course_id, description || null, planned_hours, status]
        );
        res.status(201).json(success({ module_id: result.insertId }, 'Module created successfully'));
    } catch (err) { next(err); }
});

router.put('/:moduleId', ...adminOnly, async (req, res, next) => {
    try {
        const { module_name, course_id, description, planned_hours, status } = req.body || {};
        if (![module_name, course_id, planned_hours, status].every(v => v !== undefined && v !== '')) {
            return res.status(400).json(error('Required module fields are missing'));
        }
        if (!['Upcoming', 'Ongoing', 'Completed'].includes(status)) {
            return res.status(400).json(error('Invalid module status'));
        }
        const [result] = await db.execute(
            `UPDATE modules SET module_name=?, course_id=?, description=?, planned_hours=?, status=?
             WHERE module_id=?`,
            [module_name, course_id, description || null, planned_hours, status, req.params.moduleId]
        );
        if (!result.affectedRows) return res.status(404).json(error('Module not found'));
        res.json(success(null, 'Module updated successfully'));
    } catch (err) { next(err); }
});

router.patch('/:moduleId/status', ...adminOnly, async (req, res, next) => {
    try {
        const { status } = req.body || {};
        if (!['Upcoming', 'Ongoing', 'Completed'].includes(status)) {
            return res.status(400).json(error('Invalid module status'));
        }
        const [result] = await db.execute('UPDATE modules SET status=? WHERE module_id=?', [status, req.params.moduleId]);
        if (!result.affectedRows) return res.status(404).json(error('Module not found'));
        res.json(success(null, 'Module status updated'));
    } catch (err) { next(err); }
});

router.delete('/:moduleId', ...adminOnly, async (req, res, next) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [schedules] = await connection.execute('SELECT schedule_id FROM schedules WHERE module_id=?', [req.params.moduleId]);
        const ids = schedules.map(x => x.schedule_id);
        if (ids.length) {
            const marks = ids.map(() => '?').join(',');
            await connection.execute(`DELETE FROM teaching_log WHERE schedule_id IN (${marks})`, ids);
            await connection.execute(`DELETE FROM schedule_assignments WHERE schedule_id IN (${marks})`, ids);
            await connection.execute(`DELETE FROM schedules WHERE schedule_id IN (${marks})`, ids);
        }
        // Remove the weekly plan after its generated schedules have been removed.
        await connection.execute('DELETE FROM weekly_schedules WHERE module_id=?', [req.params.moduleId]);
        const [result] = await connection.execute('DELETE FROM modules WHERE module_id=?', [req.params.moduleId]);
        if (!result.affectedRows) {
            await connection.rollback();
            return res.status(404).json(error('Module not found'));
        }
        await connection.commit();
        res.json(success(null, 'Module deleted successfully'));
    } catch (err) { await connection.rollback(); next(err); }
    finally { connection.release(); }
});

module.exports = router;
