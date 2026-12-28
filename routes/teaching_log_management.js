
const express = require('express')
const db = require('../util/db')
const { success, error } = require('../util/API-response')

const router = express.Router()


// 1. GET ALL TEACHING LOGS

router.get('/all', async (req, res) => {

    const sql = `SELECT
        tl.*,
        u.name AS staff_name,
        r.name AS reviewer_name,
        s.schedule_date,
        s.topic
        FROM teaching_log tl
        JOIN users u ON tl.staff_id = u.user_id
        LEFT JOIN users r ON tl.reveiwed_by = r.user_id
        JOIN schedules s ON tl.schedule_id = s.schedule_id`

    const [rows] = await db.execute(sql)

    res.json(success(rows))
})


// 2. GET TEACHING LOG BY ID

router.get('/:logId', async (req, res) => {

    const sql = `SELECT * FROM teaching_log
    WHERE log_id = ?`

    const [rows] = await db.execute(sql, [req.params.logId])

    if (rows[0])
        res.json(success(rows[0]))
    else
        res.json(error('Teaching log not found'))
})


// 3. GET TEACHING LOG BY SCHEDULE ID

router.get('/schedule/:scheduleId', async (req, res) => {

    const sql = `SELECT * FROM teaching_log
    WHERE schedule_id = ?`

    const [rows] = await db.execute(sql, [req.params.scheduleId])

    res.json(success(rows))
})


// 4. INSERT NEW TEACHING LOG

router.post('/add', async (req, res) => {

    const sql = `INSERT INTO teaching_log
    (schedule_id, staff_id, topic_covered, actual_start_time,
    actual_end_time, hourse_completed, remark, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`

    const {
        schedule_id,
        staff_id,
        topic_covered,
        actual_start_time,
        actual_end_time,
        hourse_completed,
        remark
    } = req.body

    const status = 'pending'

    const [result] = await db.execute(sql, [
        schedule_id,
        staff_id,
        topic_covered,
        actual_start_time,
        actual_end_time,
        hourse_completed,
        remark,
        status
    ])

    res.json(success({
        message: 'Teaching log submitted successfully',
        log_id: result.insertId
    }))
})


// 5. UPDATE TEACHING LOG BY ID

router.put('/:logId', async (req, res) => {

    const sql = `UPDATE teaching_log SET
    schedule_id = ?,
    staff_id = ?,
    topic_covered = ?,
    actual_start_time = ?,
    actual_end_time = ?,
    hourse_completed = ?,
    remark = ?
    WHERE log_id = ?`

    const {
        schedule_id,
        staff_id,
        topic_covered,
        actual_start_time,
        actual_end_time,
        hourse_completed,
        remark
    } = req.body

    const [result] = await db.execute(sql, [
        schedule_id,
        staff_id,
        topic_covered,
        actual_start_time,
        actual_end_time,
        hourse_completed,
        remark,
        req.params.logId
    ])

    res.json(success(result.affectedRows))
})


// 6. APPROVE OR REJECT TEACHING LOG

router.patch('/:logId/review', async (req, res) => {

    const { status, reveiwed_by, rejection_reason } = req.body

    if (!['pending', 'aproved', 'rejected'].includes(status))
        return res.json(error('Invalid teaching log status'))

    if (!reveiwed_by)
        return res.json(error('Reviewer ID is required'))

    if (status === 'rejected' && !rejection_reason)
        return res.json(error('Rejection reason is required'))

    const sql = `UPDATE teaching_log SET
    status = ?,
    reveiwed_by = ?,
    rejection_reason = ?,
    reviewed_at = NOW()
    WHERE log_id = ?`

    const [result] = await db.execute(sql, [
        status,
        reveiwed_by,
        status === 'rejected' ? rejection_reason : null,
        req.params.logId
    ])

    res.json(success(result.affectedRows))
})

// 7. DELETE TEACHING LOG

router.delete('/:logId', async (req, res) => {

    const sql = 'DELETE FROM teaching_log WHERE log_id = ?'

    const [result] = await db.execute(sql, [req.params.logId])

    res.json(success(result.affectedRows))
})


module.exports = router
