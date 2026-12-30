const express = require('express')
const db = require('../util/db')
const { success, error } = require('../util/API-response')
const { authenticate, authorize } = require('../middleware/auth')

const router = express.Router()

// Admin-only middleware
const adminOnly = [authenticate, authorize('admin')]


// 1. GET ALL COURSES

router.get('/', authenticate, async (req, res) => {

    const sql = `SELECT * FROM courses
    ORDER BY course_id DESC`

    const [rows] = await db.execute(sql)

    res.json(success(rows))
})


// 2. GET COURSE BY ID

router.get('/:courseId', authenticate, async (req, res) => {

    const sql = `SELECT * FROM courses
    WHERE course_id = ?`

    const [rows] = await db.execute(sql, [req.params.courseId])

    if (rows[0])
        res.json(success(rows[0]))
    else
        res.status(404).json(error('Course not found'))
})


// 3. ADD NEW COURSE - ADMIN ONLY

router.post('/', ...adminOnly, async (req, res) => {

    const sql = `INSERT INTO courses
    (course_name, description, start_date, end_date,
    total_planned_hours, status)
    VALUES (?, ?, ?, ?, ?, ?)`

    const {
        course_name,
        description,
        start_date,
        end_date,
        total_planned_hours,
        status
    } = req.body || {}

    // Validate required fields
    if (![course_name, start_date, end_date, total_planned_hours, status]
        .every(v => v !== undefined && v !== '')) {

        return res.status(400).json(error('Required course fields are missing'))
    }

    // Validate course status
    if (!['Upcoming', 'Ongoing', 'Completed'].includes(status)) {

        return res.status(400).json(error('Invalid course status'))
    }

    const [result] = await db.execute(sql, [
        course_name,
        description || null,
        start_date,
        end_date,
        total_planned_hours,
        status
    ])

    res.status(201).json(success({
        course_id: result.insertId
    }, 'Course created successfully'))
})


// 4. UPDATE COURSE BY ID - ADMIN ONLY

router.put('/:courseId', ...adminOnly, async (req, res) => {

    const sql = `UPDATE courses SET
    course_name = ?,
    description = ?,
    start_date = ?,
    end_date = ?,
    total_planned_hours = ?,
    status = ?
    WHERE course_id = ?`

    const {
        course_name,
        description,
        start_date,
        end_date,
        total_planned_hours,
        status
    } = req.body || {}

    // Validate required fields
    if (![course_name, start_date, end_date, total_planned_hours, status]
        .every(v => v !== undefined && v !== '')) {

        return res.status(400).json(error('Required course fields are missing'))
    }

    // Validate course status
    if (!['Upcoming', 'Ongoing', 'Completed'].includes(status)) {

        return res.status(400).json(error('Invalid course status'))
    }

    const [result] = await db.execute(sql, [
        course_name,
        description || null,
        start_date,
        end_date,
        total_planned_hours,
        status,
        req.params.courseId
    ])

    if (!result.affectedRows)
        return res.status(404).json(error('Course not found'))

    res.json(success(null, 'Course updated successfully'))
})


// 5. DELETE COURSE AND DEPENDENT RECORDS - ADMIN ONLY

router.delete('/:courseId', ...adminOnly, async (req, res) => {

    const connection = await db.getConnection()

    try {

        // Start transaction
        await connection.beginTransaction()

        // Get all modules belonging to the course
        const [mods] = await connection.execute(
            'SELECT module_id FROM modules WHERE course_id = ?',
            [req.params.courseId]
        )

        const moduleIds = mods.map(m => m.module_id)

        // Delete records related to module schedules
        if (moduleIds.length) {

            const placeholders = moduleIds.map(() => '?').join(',')

            const [schedules] = await connection.execute(
                `SELECT schedule_id FROM schedules
                WHERE module_id IN (${placeholders}) OR course_id = ?`,
                [...moduleIds, req.params.courseId]
            )

            const scheduleIds = schedules.map(s => s.schedule_id)

            if (scheduleIds.length) {

                const sp = scheduleIds.map(() => '?').join(',')

                // Delete teaching logs
                await connection.execute(
                    `DELETE FROM teaching_log
                    WHERE schedule_id IN (${sp})`,
                    scheduleIds
                )

                // Delete schedule assignments
                await connection.execute(
                    `DELETE FROM schedule_assignments
                    WHERE schedule_id IN (${sp})`,
                    scheduleIds
                )
            }
        }

        // Get remaining schedules directly linked to course
        const [courseSchedules] = await connection.execute(
            'SELECT schedule_id FROM schedules WHERE course_id = ?',
            [req.params.courseId]
        )

        const extraIds = courseSchedules.map(s => s.schedule_id)

        if (extraIds.length) {

            const sp = extraIds.map(() => '?').join(',')

            // Delete teaching logs
            await connection.execute(
                `DELETE FROM teaching_log
                WHERE schedule_id IN (${sp})`,
                extraIds
            )

            // Delete schedule assignments
            await connection.execute(
                `DELETE FROM schedule_assignments
                WHERE schedule_id IN (${sp})`,
                extraIds
            )
        }

        // Delete schedules
        await connection.execute(
            'DELETE FROM schedules WHERE course_id = ?',
            [req.params.courseId]
        )

        // Delete weekly schedules
        await connection.execute(
            'DELETE FROM weekly_schedules WHERE course_id = ?',
            [req.params.courseId]
        )

        // Delete modules
        await connection.execute(
            'DELETE FROM modules WHERE course_id = ?',
            [req.params.courseId]
        )

        // Delete course
        const [result] = await connection.execute(
            'DELETE FROM courses WHERE course_id = ?',
            [req.params.courseId]
        )

        if (!result.affectedRows) {

            await connection.rollback()

            return res.status(404).json(error('Course not found'))
        }

        // Commit transaction
        await connection.commit()

        res.json(success(null, 'Course and its dependent records deleted'))

    } catch (err) {

        await connection.rollback()

        throw err

    } finally {

        connection.release()
    }
})


module.exports = router