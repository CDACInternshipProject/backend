
const express = require('express');
const db = require('../util/db');
const { authenticate, authorize } = require('../middleware/auth');
const { success, error } = require('../util/API-response');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get logged-in user's ID
const getUserId = (req) => req.user.id;

// Check user role
const isAdmin = (req) =>
    req.user.role?.toLowerCase() === 'admin';


// 1. POST /logs/add
// Staff submits a teaching log


// 1. POST /logs/add
// Staff can submit multiple teaching logs for one schedule.

router.post('/add', authorize('staff'), async (req, res) => {
    try {
        const {
            scheduleId,
            topicsCovered,
            actualStartTime,
            actualEndTime,
            hoursCompleted,
            remarks
        } = req.body;

        const staffId = getUserId(req);

        if (!scheduleId || !topicsCovered ||
            !actualStartTime || !actualEndTime ||
            hoursCompleted == null) {
            return res.status(400).json(
                error('All required teaching log fields must be provided')
            );
        }

        // Check whether the schedule is assigned to this staff member
       const [schedule] = await db.execute(
    `SELECT s.schedule_id
     FROM schedules s
     JOIN schedule_assignments sa
        ON s.schedule_id = sa.schedule_id
     WHERE s.schedule_id = ?
     AND sa.staff_id = ?`,
    [scheduleId, staffId]
);

        if (schedule.length === 0) {
            return res.status(404).json(
                error('Schedule not found or not assigned to you')
            );
        }

        // Multiple teaching logs are allowed for the same schedule.
        const sql = `
            INSERT INTO teaching_log (
                schedule_id,
                staff_id,
                topic_covered,
                actual_start_time,
                actual_end_time,
                hourse_completed,
                remark,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
        `;

        const [result] = await db.execute(sql, [
            scheduleId,
            staffId,
            topicsCovered,
            actualStartTime,
            actualEndTime,
            hoursCompleted,
            remarks || null
        ]);

        res.status(201).json(success({
            message: 'Teaching log submitted successfully',
            logId: result.insertId,
            status: 'pending'
        }));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});



// 2. GET /logs/my
// Staff views only their own teaching logs

router.get('/my', authorize('staff'), async (req, res) => {
    try {
        const staffId = getUserId(req);

        const sql = `
            SELECT
                tl.*,
                s.schedule_date,
                s.topic AS scheduled_topic
            FROM teaching_log tl
            JOIN schedules s
                ON tl.schedule_id = s.schedule_id
            WHERE tl.staff_id = ?
            ORDER BY tl.log_id DESC
        `;

        const [rows] = await db.execute(sql, [staffId]);

        res.json(success(rows));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});


// 3. GET /logs/all
// Admin views all teaching logs

router.get('/all', authorize('admin'), async (req, res) => {
    try {
        const sql = `
            SELECT
                tl.*,
                u.name AS staff_name,
                r.name AS reviewer_name,
                s.schedule_date,
                s.topic AS scheduled_topic
            FROM teaching_log tl
            JOIN users u
                ON tl.staff_id = u.user_id
            LEFT JOIN users r
                ON tl.reveiwed_by = r.user_id
            JOIN schedules s
                ON tl.schedule_id = s.schedule_id
            ORDER BY tl.log_id DESC
        `;

        const [rows] = await db.execute(sql);

        res.json(success(rows));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});


// 4. GET /logs/:logId
// Admin can view all logs.
// Staff can view only their own logs.

router.get('/:logId', async (req, res) => {
    try {
        const { logId } = req.params;

        const sql = `
            SELECT *
            FROM teaching_log
            WHERE log_id = ?
        `;

        const [rows] = await db.execute(sql, [logId]);

        if (rows.length === 0) {
            return res.status(404).json(
                error('Teaching log not found')
            );
        }

        const log = rows[0];

        if (!isAdmin(req) && log.staff_id !== getUserId(req)) {
            return res.status(403).json(
                error('You can only view your own teaching logs')
            );
        }

        res.json(success(log));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});


// 5. PUT /logs/:logId
// Staff can update their own pending or rejected logs.
// Updated log status automatically becomes pending.

router.put('/:logId', authorize('staff'), async (req, res) => {
    try {
        const { logId } = req.params;

        const {
            topicsCovered,
            actualStartTime,
            actualEndTime,
            hoursCompleted,
            remarks
        } = req.body;

        const staffId = getUserId(req);

        if (!topicsCovered || !actualStartTime ||
            !actualEndTime || hoursCompleted == null) {
            return res.status(400).json(
                error('All teaching log fields are required')
            );
        }

        // Check ownership and current status
        const [logs] = await db.execute(
            `SELECT *
             FROM teaching_log
             WHERE log_id = ? AND staff_id = ?`,
            [logId, staffId]
        );

        if (logs.length === 0) {
            return res.status(404).json(
                error('Teaching log not found')
            );
        }

        if (!['pending', 'rejected'].includes(logs[0].status)) {
            return res.status(403).json(
                error('Approved teaching logs cannot be updated')
            );
        }

        const sql = `
            UPDATE teaching_log SET
                topic_covered = ?,
                actual_start_time = ?,
                actual_end_time = ?,
                hourse_completed = ?,
                remark = ?,
                status = 'pending',
                rejection_reason = NULL,
                reveiwed_by = NULL,
                reviewed_at = NULL
            WHERE log_id = ? AND staff_id = ?
        `;

        await db.execute(sql, [
            topicsCovered,
            actualStartTime,
            actualEndTime,
            hoursCompleted,
            remarks || null,
            logId,
            staffId
        ]);

        res.json(success({
            message: 'Teaching log updated successfully',
            status: 'pending'
        }));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});


// 6. DELETE /logs/:logId
// Staff can delete their own pending or rejected logs.

router.delete('/:logId', authorize('staff'), async (req, res) => {
    try {
        const { logId } = req.params;
        const staffId = getUserId(req);

        const [logs] = await db.execute(
            `SELECT status
             FROM teaching_log
             WHERE log_id = ? AND staff_id = ?`,
            [logId, staffId]
        );

        if (logs.length === 0) {
            return res.status(404).json(
                error('Teaching log not found')
            );
        }

        if (!['pending', 'rejected'].includes(logs[0].status)) {
            return res.status(403).json(
                error('Approved teaching logs cannot be deleted')
            );
        }

        await db.execute(
            `DELETE FROM teaching_log
             WHERE log_id = ? AND staff_id = ?`,
            [logId, staffId]
        );

        res.json(success({
            message: 'Teaching log deleted successfully'
        }));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});


// 7. PUT /logs/:logId/review
// Admin approves or rejects a teaching log.

router.put('/:logId/review', authorize('admin'), async (req, res) => {
    try {
        const { logId } = req.params;

        const { status, rejectionReason } = req.body;

        const reviewerId = getUserId(req);

        if (!['approved', 'rejected'].includes(status)) {
            return res.status(400).json(
                error('Status must be approved or rejected')
            );
        }

        if (status === 'rejected' && !rejectionReason) {
            return res.status(400).json(
                error('Rejection reason is required')
            );
        }

        // Check whether teaching log exists
        const [logs] = await db.execute(
            `SELECT log_id, status
             FROM teaching_log
             WHERE log_id = ?`,
            [logId]
        );

        if (logs.length === 0) {
            return res.status(404).json(
                error('Teaching log not found')
            );
        }

        if (logs[0].status !== 'pending') {
            return res.status(400).json(
                error('Only pending teaching logs can be reviewed')
            );
        }

        const sql = `
            UPDATE teaching_log SET
                status = ?,
                reveiwed_by = ?,
                rejection_reason = ?,
                reviewed_at = NOW()
            WHERE log_id = ?
        `;

        await db.execute(sql, [
            status,
            reviewerId,
            status === 'rejected' ? rejectionReason : null,
            logId
        ]);

        res.json(success({
            message: `Teaching log ${status} successfully`,
            status
        }));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});


module.exports = router;
