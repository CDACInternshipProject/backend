
const express = require('express');
const db = require('../util/db');
const { authenticate, authorize } = require('../middleware/auth');
const { success, error } = require('../util/API-response');

const router = express.Router();

router.use(authenticate);

// All weekly schedule routes are Admin only
const adminOnly = authorize('admin');

const getUserId = (req) => req.user.id;

// Convert date into YYYY-MM-DD
const formatDate = (date) => {
    return date.toISOString().split('T')[0];
};

// Generate dates between startDate and endDate
const generateDates = (startDate, endDate, workingDays) => {
    const dates = [];

    const start = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);

    while (start <= end) {
        const day = start.toLocaleDateString('en-US', {
            weekday: 'long',
            timeZone: 'UTC'
        }).toLowerCase();

        if (workingDays.includes(day)) {
            dates.push(formatDate(start));
        }

        start.setUTCDate(start.getUTCDate() + 1);
    }

    return dates;
};

// Validate weekly schedule request
const validateWeeklySchedule = (body) => {
    const {
        courseId,
        moduleId,
        startDate,
        endDate,
        workingDays,
        sessions
    } = body;

    if (!courseId || !moduleId || !startDate ||
        !endDate || !Array.isArray(workingDays) ||
        !Array.isArray(sessions) ||
        workingDays.length === 0 || sessions.length === 0) {
        return 'All weekly schedule fields are required';
    }

    const start = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return 'Invalid start date or end date';
    }

    if (end < start) {
        return 'End date cannot be before start date';
    }

    const difference = (end - start) / (1000 * 60 * 60 * 24);

    if (difference > 6) {
        return 'Weekly schedule cannot cover more than seven consecutive days';
    }

    const allowedDays = [
        'monday', 'tuesday', 'wednesday',
        'thursday', 'friday', 'saturday', 'sunday'
    ];

    const normalizedDays = workingDays.map(day =>
        String(day).toLowerCase()
    );

    if (normalizedDays.some(day => !allowedDays.includes(day))) {
        return 'Invalid working day provided';
    }

    if (new Set(normalizedDays).size !== normalizedDays.length) {
        return 'Duplicate working days are not allowed';
    }

    for (const session of sessions) {
        const {
            staffIds,
            startTime,
            endTime,
            sessionType,
            topic
        } = session;

        if (!Array.isArray(staffIds) || staffIds.length === 0 ||
            !startTime || !endTime || !sessionType || !topic) {
            return 'Every session must have staffIds, startTime, endTime, sessionType and topic';
        }

        if (new Set(staffIds).size !== staffIds.length ||
            staffIds.some(id => !Number.isInteger(Number(id)) || Number(id) <= 0)) {
            return 'Invalid or duplicate staff ID in session';
        }

        if (endTime <= startTime) {
            return 'Session end time must be after start time';
        }

        const type = String(sessionType).toLowerCase();

        if (!['theory', 'lab', 'lecture', 'practical'].includes(type)) {
            return 'Session type must be theory or lab';
        }
    }

    return null;
};

// Convert request session type to MySQL ENUM
const getSessionType = (type) => {
    const value = String(type).toLowerCase();

    if (value === 'theory' || value === 'lecture') {
        return 'Lecture';
    }

    return 'Practical';
};

// Create daily sessions and staff assignments
const generateSessions = async (
    connection,
    weeklyScheduleId,
    courseId,
    moduleId,
    createdBy,
    dates,
    sessions
) => {
    let sessionCount = 0;
    let assignmentCount = 0;

    for (const date of dates) {
        for (const session of sessions) {

            const staffIds = session.staffIds.map(Number);

            // schedules table requires one staff_id.
            // Store the first assigned staff member here.
            const [scheduleResult] = await connection.execute(
                `INSERT INTO schedules (
                    course_id,
                    module_id,
                    staff_id,
                    schedule_date,
                    start_time,
                    end_time,
                    session_type,
                    topic,
                    status,
                    created_by,
                    weekly_schedule_id
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)`,
                [
                    courseId,
                    moduleId,
                    staffIds[0],
                    date,
                    session.startTime,
                    session.endTime,
                    getSessionType(session.sessionType),
                    session.topic,
                    createdBy,
                    weeklyScheduleId
                ]
            );

            const scheduleId = scheduleResult.insertId;
            sessionCount++;

            // Insert all assigned staff members
            for (const staffId of staffIds) {
                await connection.execute(
                    `INSERT INTO schedule_assignments
                    (schedule_id, staff_id)
                    VALUES (?, ?)`,
                    [scheduleId, staffId]
                );

                assignmentCount++;
            }
        }
    }

    return { sessionCount, assignmentCount };
};


// --------------------------------------------------
// 1. POST /schedule/weekly/add
// Create weekly schedule
// --------------------------------------------------

router.post('/add', adminOnly, async (req, res) => {
    const connection = await db.getConnection();

    try {
        const validationError = validateWeeklySchedule(req.body);

        if (validationError) {
            return res.status(400).json(error(validationError));
        }

        const {
            courseId,
            moduleId,
            startDate,
            endDate,
            workingDays,
            sessions
        } = req.body;

        const createdBy = getUserId(req);

        const normalizedDays = workingDays.map(day =>
            String(day).toLowerCase()
        );

        const dates = generateDates(
            startDate,
            endDate,
            normalizedDays
        );

        if (dates.length === 0) {
            return res.status(400).json(
                error('No working days found in the selected date range')
            );
        }

        await connection.beginTransaction();

        const [weeklyResult] = await connection.execute(
            `INSERT INTO weekly_schedules (
                course_id,
                module_id,
                start_date,
                end_date,
                working_days,
                created_by
            )
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                courseId,
                moduleId,
                startDate,
                endDate,
                JSON.stringify(normalizedDays),
                createdBy
            ]
        );

        const weeklyScheduleId = weeklyResult.insertId;

        const counts = await generateSessions(
            connection,
            weeklyScheduleId,
            courseId,
            moduleId,
            createdBy,
            dates,
            sessions
        );

        await connection.commit();

        res.status(201).json(success({
            message: 'Weekly schedule created successfully',
            weeklyScheduleId,
            generatedSessionCount: counts.sessionCount,
            assignmentCount: counts.assignmentCount
        }));

    } catch (err) {
        await connection.rollback();
        res.status(500).json(error(err.message));

    } finally {
        connection.release();
    }
});


// --------------------------------------------------
// 2. GET /schedule/weekly/all
// Get all weekly schedules
// --------------------------------------------------

router.get('/all', adminOnly, async (req, res) => {
    try {
        const sql = `
            SELECT
                ws.*,
                c.course_name,
                m.module_name,
                u.name AS created_by_name,

                (
                    SELECT COUNT(*)
                    FROM schedules s
                    WHERE s.weekly_schedule_id = ws.weekly_schedule_id
                ) AS generated_session_count,

                (
                    SELECT COUNT(*)
                    FROM schedule_assignments sa
                    JOIN schedules s
                        ON sa.schedule_id = s.schedule_id
                    WHERE s.weekly_schedule_id = ws.weekly_schedule_id
                ) AS assignment_count

            FROM weekly_schedules ws

            LEFT JOIN courses c
                ON ws.course_id = c.course_id

            LEFT JOIN modules m
                ON ws.module_id = m.module_id

            LEFT JOIN users u
                ON ws.created_by = u.user_id

            ORDER BY ws.weekly_schedule_id DESC
        `;

        const [rows] = await db.execute(sql);

        res.json(success(rows));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});


// --------------------------------------------------
// 3. GET /schedule/weekly/:weeklyScheduleId
// Get weekly schedule details with daily sessions
// and assigned staff
// --------------------------------------------------

router.get('/:weeklyScheduleId', adminOnly, async (req, res) => {
    try {
        const { weeklyScheduleId } = req.params;

        const [weeklyRows] = await db.execute(
            `SELECT *
             FROM weekly_schedules
             WHERE weekly_schedule_id = ?`,
            [weeklyScheduleId]
        );

        if (weeklyRows.length === 0) {
            return res.status(404).json(
                error('Weekly schedule not found')
            );
        }

        const [sessions] = await db.execute(
            `SELECT
                s.schedule_id,
                s.course_id,
                s.module_id,
                s.schedule_date,
                s.start_time,
                s.end_time,
                s.session_type,
                s.topic,
                s.status,
                s.staff_id,
                u.name AS primary_staff_name
             FROM schedules s
             LEFT JOIN users u
                ON s.staff_id = u.user_id
             WHERE s.weekly_schedule_id = ?
             ORDER BY s.schedule_date, s.start_time`,
            [weeklyScheduleId]
        );

        for (const session of sessions) {
            const [staff] = await db.execute(
                `SELECT
                    sa.staff_id,
                    u.name,
                    u.email
                 FROM schedule_assignments sa
                 JOIN users u
                    ON sa.staff_id = u.user_id
                 WHERE sa.schedule_id = ?`,
                [session.schedule_id]
            );

            session.assignedStaff = staff;
        }

        res.json(success({
            weeklySchedule: weeklyRows[0],
            sessions
        }));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});


// --------------------------------------------------
// 4. PUT /schedule/weekly/:weeklyScheduleId
// Update weekly schedule and regenerate sessions
// --------------------------------------------------

router.put('/:weeklyScheduleId', adminOnly, async (req, res) => {
    const connection = await db.getConnection();

    try {
        const { weeklyScheduleId } = req.params;

        const validationError = validateWeeklySchedule(req.body);

        if (validationError) {
            return res.status(400).json(error(validationError));
        }

        const {
            courseId,
            moduleId,
            startDate,
            endDate,
            workingDays,
            sessions
        } = req.body;

        const normalizedDays = workingDays.map(day =>
            String(day).toLowerCase()
        );

        const dates = generateDates(
            startDate,
            endDate,
            normalizedDays
        );

        if (dates.length === 0) {
            return res.status(400).json(
                error('No working days found in the selected date range')
            );
        }

        await connection.beginTransaction();

        const [weeklyRows] = await connection.execute(
            `SELECT weekly_schedule_id
             FROM weekly_schedules
             WHERE weekly_schedule_id = ?
             FOR UPDATE`,
            [weeklyScheduleId]
        );

        if (weeklyRows.length === 0) {
            await connection.rollback();

            return res.status(404).json(
                error('Weekly schedule not found')
            );
        }

        // Prevent update if any generated session has a teaching log
        const [logs] = await connection.execute(
            `SELECT tl.log_id
             FROM teaching_log tl
             JOIN schedules s
                ON tl.schedule_id = s.schedule_id
             WHERE s.weekly_schedule_id = ?
             LIMIT 1`,
            [weeklyScheduleId]
        );

        if (logs.length > 0) {
            await connection.rollback();

            return res.status(409).json(
                error('Weekly schedule cannot be updated because a teaching log already exists')
            );
        }

        await connection.execute(
            `UPDATE weekly_schedules SET
                course_id = ?,
                module_id = ?,
                start_date = ?,
                end_date = ?,
                working_days = ?
             WHERE weekly_schedule_id = ?`,
            [
                courseId,
                moduleId,
                startDate,
                endDate,
                JSON.stringify(normalizedDays),
                weeklyScheduleId
            ]
        );

        // Delete old assignments first
        await connection.execute(
            `DELETE sa
             FROM schedule_assignments sa
             JOIN schedules s
                ON sa.schedule_id = s.schedule_id
             WHERE s.weekly_schedule_id = ?`,
            [weeklyScheduleId]
        );

        // Delete old generated sessions
        await connection.execute(
            `DELETE FROM schedules
             WHERE weekly_schedule_id = ?`,
            [weeklyScheduleId]
        );

        const counts = await generateSessions(
            connection,
            Number(weeklyScheduleId),
            courseId,
            moduleId,
            getUserId(req),
            dates,
            sessions
        );

        await connection.commit();

        res.json(success({
            message: 'Weekly schedule updated and daily sessions regenerated successfully',
            weeklyScheduleId: Number(weeklyScheduleId),
            generatedSessionCount: counts.sessionCount,
            assignmentCount: counts.assignmentCount
        }));

    } catch (err) {
        await connection.rollback();
        res.status(500).json(error(err.message));

    } finally {
        connection.release();
    }
});


// --------------------------------------------------
// 5. DELETE /schedule/weekly/:weeklyScheduleId
// Delete weekly schedule and generated sessions
// --------------------------------------------------

router.delete('/:weeklyScheduleId', adminOnly, async (req, res) => {
    const connection = await db.getConnection();

    try {
        const { weeklyScheduleId } = req.params;

        await connection.beginTransaction();

        const [weeklyRows] = await connection.execute(
            `SELECT weekly_schedule_id
             FROM weekly_schedules
             WHERE weekly_schedule_id = ?
             FOR UPDATE`,
            [weeklyScheduleId]
        );

        if (weeklyRows.length === 0) {
            await connection.rollback();

            return res.status(404).json(
                error('Weekly schedule not found')
            );
        }

        // Check whether any generated session has a teaching log
        const [logs] = await connection.execute(
            `SELECT tl.log_id
             FROM teaching_log tl
             JOIN schedules s
                ON tl.schedule_id = s.schedule_id
             WHERE s.weekly_schedule_id = ?
             LIMIT 1`,
            [weeklyScheduleId]
        );

        if (logs.length > 0) {
            await connection.rollback();

            return res.status(409).json(
                error('Weekly schedule cannot be deleted because a teaching log already exists')
            );
        }

        // Delete assignments
        await connection.execute(
            `DELETE sa
             FROM schedule_assignments sa
             JOIN schedules s
                ON sa.schedule_id = s.schedule_id
             WHERE s.weekly_schedule_id = ?`,
            [weeklyScheduleId]
        );

        // Delete generated daily sessions
        await connection.execute(
            `DELETE FROM schedules
             WHERE weekly_schedule_id = ?`,
            [weeklyScheduleId]
        );

        // Delete weekly schedule
        await connection.execute(
            `DELETE FROM weekly_schedules
             WHERE weekly_schedule_id = ?`,
            [weeklyScheduleId]
        );

        await connection.commit();

        res.json(success({
            message: 'Weekly schedule and its generated daily sessions deleted successfully'
        }));

    } catch (err) {
        await connection.rollback();
        res.status(500).json(error(err.message));

    } finally {
        connection.release();
    }
});


module.exports = router;
