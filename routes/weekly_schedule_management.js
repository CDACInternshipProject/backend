
const express = require('express')
const db = require('../util/db')
const { success, error } = require('../util/API-response')

const router = express.Router()

// Helper function to generate daily sessions
async function generateSessions(connection, weeklyScheduleId, data) {

    const start = new Date(data.startDate + 'T00:00:00Z')
    const end = new Date(data.endDate + 'T00:00:00Z')

    const workingDays = data.workingDays.map(day => day.toLowerCase())

    let sessionCount = 0
    let assignmentCount = 0

    for (let date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {

        const day = ['sunday', 'monday', 'tuesday', 'wednesday',
            'thursday', 'friday', 'saturday'][date.getUTCDay()]

        if (workingDays.includes(day)) {

            const scheduleDate = date.toISOString().split('T')[0]

            for (const session of data.sessions) {

                const staffIds = session.staffIds

                if (!staffIds || staffIds.length === 0) {
                    throw new Error('At least one staff member is required')
                }

                let sessionType = session.sessionType.toLowerCase()

                if (sessionType === 'theory')
                    sessionType = 'Lecture'
                else if (sessionType === 'lab')
                    sessionType = 'Practical'

                if (!['Lecture', 'Practical'].includes(sessionType)) {
                    throw new Error('Invalid session type')
                }

                const sql = `INSERT INTO schedules
                (course_id, module_id, staff_id, schedule_date,
                start_time, end_time, session_type, topic,
                status, created_by, weekly_schedule_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)`

                const [result] = await connection.execute(sql, [
                    data.courseId,
                    data.moduleId,
                    staffIds[0],
                    scheduleDate,
                    session.startTime,
                    session.endTime,
                    sessionType,
                    session.topic,
                    data.createdBy,
                    weeklyScheduleId
                ])

                const scheduleId = result.insertId
                sessionCount++

                // Assign all staff members to this session
                for (const staffId of staffIds) {

                    const assignSql = `INSERT INTO schedule_assignments
                    (schedule_id, staff_id) VALUES (?, ?)`

                    await connection.execute(assignSql, [
                        scheduleId, staffId
                    ])

                    assignmentCount++
                }
            }
        }
    }

    return { sessionCount, assignmentCount }
}


// 1. POST - CREATE WEEKLY SCHEDULE

router.post('/add', async (req, res) => {

    const connection = await db.getConnection()

    try {

        const {
            courseId, moduleId, startDate, endDate,
            workingDays, sessions
        } = req.body

        if (!courseId || !moduleId || !startDate || !endDate ||
            !Array.isArray(workingDays) || !workingDays.length ||
            !Array.isArray(sessions) || !sessions.length) {
            return res.json(error('Please provide all required fields'))
        }

        const start = new Date(startDate + 'T00:00:00Z')
        const end = new Date(endDate + 'T00:00:00Z')

        const days = (end - start) / (1000 * 60 * 60 * 24)

        if (isNaN(start.getTime()) || isNaN(end.getTime()) ||
            days < 0 || days > 6) {
            return res.json(error('Date range must be between 1 and 7 days'))
        }

        const validDays = [
            'monday', 'tuesday', 'wednesday',
            'thursday', 'friday', 'saturday', 'sunday'
        ]

        if (workingDays.some(day => !validDays.includes(day.toLowerCase()))) {
            return res.json(error('Invalid working day'))
        }

        for (const session of sessions) {
            if (!Array.isArray(session.staffIds) ||
                session.staffIds.length === 0 ||
                !session.startTime || !session.endTime ||
                !session.sessionType || !session.topic) {
                return res.json(error('Invalid session details'))
            }
        }

        await connection.beginTransaction()

        const sql = `INSERT INTO weekly_schedules
        (course_id, module_id, start_date, end_date,
        working_days, created_by)
        VALUES (?, ?, ?, ?, ?, ?)`

        const [result] = await connection.execute(sql, [
            courseId,
            moduleId,
            startDate,
            endDate,
            JSON.stringify(workingDays),
            req.body.createdBy || 1
        ])

        const weeklyScheduleId = result.insertId

        const counts = await generateSessions(
            connection, weeklyScheduleId, req.body
        )

        await connection.commit()

        res.json(success({
            weeklyScheduleId,
            generatedSessions: counts.sessionCount,
            staffAssignments: counts.assignmentCount,
            message: 'Weekly schedule created successfully'
        }))

    } catch (err) {
        await connection.rollback()
        console.log('Error:', err)
        res.json(error(err.message))
    } finally {
        connection.release()
    }
})


// 2. GET ALL WEEKLY SCHEDULES

router.get('/all', async (req, res) => {

    const sql = `SELECT
        ws.*,
        c.course_name,
        m.module_name,
        COUNT(DISTINCT s.schedule_id) AS total_sessions,
        COUNT(sa.assignment_id) AS total_assignments
        FROM weekly_schedules ws
        JOIN courses c ON ws.course_id = c.course_id
        JOIN modules m ON ws.module_id = m.module_id
        LEFT JOIN schedules s
            ON ws.weekly_schedule_id = s.weekly_schedule_id
        LEFT JOIN schedule_assignments sa
            ON s.schedule_id = sa.schedule_id
        GROUP BY ws.weekly_schedule_id`

    const [rows] = await db.execute(sql)

    res.json(success(rows))
})


// 3. GET WEEKLY SCHEDULE BY ID

router.get('/:weeklyScheduleId', async (req, res) => {

    const id = req.params.weeklyScheduleId

    const sql = `SELECT * FROM weekly_schedules
    WHERE weekly_schedule_id = ?`

    const [rows] = await db.execute(sql, [id])

    if (!rows[0])
        return res.json(error('Weekly schedule not found'))

    const sessionSql = `SELECT * FROM schedules
    WHERE weekly_schedule_id = ?`

    const [sessions] = await db.execute(sessionSql, [id])

    const assignmentSql = `SELECT
        sa.assignment_id,
        sa.schedule_id,
        sa.staff_id,
        u.name AS staff_name
        FROM schedule_assignments sa
        JOIN users u ON sa.staff_id = u.user_id
        JOIN schedules s ON sa.schedule_id = s.schedule_id
        WHERE s.weekly_schedule_id = ?`

    const [assignments] = await db.execute(assignmentSql, [id])

    res.json(success({
        weeklySchedule: rows[0],
        sessions,
        assignments
    }))
})


// 4. PUT - UPDATE WEEKLY SCHEDULE

router.put('/:weeklyScheduleId', async (req, res) => {

    const connection = await db.getConnection()

    try {

        const id = req.params.weeklyScheduleId

        await connection.beginTransaction()

        const [weekly] = await connection.execute(
            'SELECT * FROM weekly_schedules WHERE weekly_schedule_id = ?',
            [id]
        )

        if (!weekly[0]) {
            await connection.rollback()
            return res.json(error('Weekly schedule not found'))
        }

        // Check whether any session has a teaching log
        const [logs] = await connection.execute(
            `SELECT tl.log_id
            FROM teaching_log tl
            JOIN schedules s ON tl.schedule_id = s.schedule_id
            WHERE s.weekly_schedule_id = ?`,
            [id]
        )

        if (logs.length > 0) {
            await connection.rollback()
            return res.json(error(
                'Cannot update weekly schedule because teaching logs exist'
            ))
        }

        const {
            courseId, moduleId, startDate, endDate,
            workingDays, sessions
        } = req.body

        if (!courseId || !moduleId || !startDate || !endDate ||
            !Array.isArray(workingDays) || !workingDays.length ||
            !Array.isArray(sessions) || !sessions.length) {
            await connection.rollback()
            return res.json(error('Please provide all required fields'))
        }

        const start = new Date(startDate + 'T00:00:00Z')
        const end = new Date(endDate + 'T00:00:00Z')
        const days = (end - start) / (1000 * 60 * 60 * 24)

        const validDays = [
            'monday', 'tuesday', 'wednesday',
            'thursday', 'friday', 'saturday', 'sunday'
        ]

        if (isNaN(start.getTime()) || isNaN(end.getTime()) ||
            days < 0 || days > 6 ||
            workingDays.some(day => !validDays.includes(day.toLowerCase())) ||
            sessions.some(s => !Array.isArray(s.staffIds) ||
                !s.staffIds.length || !s.startTime || !s.endTime ||
                !s.sessionType || !s.topic)) {

            await connection.rollback()
            return res.json(error('Invalid weekly schedule details'))
        }

        // Delete old assignments
        await connection.execute(
            `DELETE sa FROM schedule_assignments sa
            JOIN schedules s ON sa.schedule_id = s.schedule_id
            WHERE s.weekly_schedule_id = ?`,
            [id]
        )

        // Delete old daily sessions
        await connection.execute(
            'DELETE FROM schedules WHERE weekly_schedule_id = ?',
            [id]
        )

        // Update weekly plan
        await connection.execute(
            `UPDATE weekly_schedules SET
            course_id = ?, module_id = ?, start_date = ?,
            end_date = ?, working_days = ?
            WHERE weekly_schedule_id = ?`,
            [
                courseId, moduleId, startDate, endDate,
                JSON.stringify(workingDays), id
            ]
        )

        const data = {
            ...req.body,
            createdBy: weekly[0].created_by
        }

        const counts = await generateSessions(connection, id, data)

        await connection.commit()

        res.json(success({
            message: 'Weekly schedule updated and sessions regenerated',
            generatedSessions: counts.sessionCount,
            staffAssignments: counts.assignmentCount
        }))

    } catch (err) {
        await connection.rollback()
        console.log('Error:', err)
        res.json(error(err.message))
    } finally {
        connection.release()
    }
})


// 5. DELETE WEEKLY SCHEDULE

router.delete('/:weeklyScheduleId', async (req, res) => {

    const connection = await db.getConnection()

    try {

        const id = req.params.weeklyScheduleId

        await connection.beginTransaction()

        const [rows] = await connection.execute(
            'SELECT * FROM weekly_schedules WHERE weekly_schedule_id = ?',
            [id]
        )

        if (!rows[0]) {
            await connection.rollback()
            return res.json(error('Weekly schedule not found'))
        }

        // Check teaching logs
        const [logs] = await connection.execute(
            `SELECT tl.log_id
            FROM teaching_log tl
            JOIN schedules s ON tl.schedule_id = s.schedule_id
            WHERE s.weekly_schedule_id = ?`,
            [id]
        )

        if (logs.length > 0) {
            await connection.rollback()
            return res.json(error(
                'Cannot delete weekly schedule because teaching logs exist'
            ))
        }

        await connection.execute(
            `DELETE sa FROM schedule_assignments sa
            JOIN schedules s ON sa.schedule_id = s.schedule_id
            WHERE s.weekly_schedule_id = ?`,
            [id]
        )

        await connection.execute(
            'DELETE FROM schedules WHERE weekly_schedule_id = ?',
            [id]
        )

        await connection.execute(
            'DELETE FROM weekly_schedules WHERE weekly_schedule_id = ?',
            [id]
        )

        await connection.commit()

        res.json(success('Weekly schedule deleted successfully'))

    } catch (err) {
        await connection.rollback()
        console.log('Error:', err)
        res.json(error(err.message))
    } finally {
        connection.release()
    }
})

module.exports = router
