const express = require('express')
const db = require('../util/db.js')
const{success,error} = require('../util/API-response.js')

const router = express.Router()

// Get All Courses
router.get("/",async(req,res)=>{
    const sql = "SELECT * FROM courses"
    const[rows] = await db.execute(sql)
        res.json(success(rows))
})

//Get Courses By ID
router.get("/:course_id",async (req,res) =>{
    const sql = "SELECT * FROM courses WHERE course_id = ?"
    const [rows] = await db.execute(sql,[req.params.course_id])
    if(rows[0])
        res.json(success(rows))
    else
        res.json(error("Course Not Found By Given ID"))
})


//Add New Course In The List
router.post("/",async (req,res) => {
    const sql = "INSERT INTO courses(course_name, description, start_date, end_date, total_planned_hours, status)VALUES(?,?,?,?,?,?)"
    const {course_name, description, start_date, end_date, total_planned_hours, status} = req.body
    const[result] = await db.execute(sql,[course_name, description, start_date, end_date, total_planned_hours, status])
        res.json(success(result.affectedRows))


})


//Update The Course
router.put("/:course_id",async (req,res) => {
    const sql = "UPDATE courses SET course_name=?, description=?, start_date=?, end_date=?, total_planned_hours=?,status=? WHERE course_id=?"
    const{course_name, description, start_date, end_date, total_planned_hours, status} = req.body
    const[result] = await db.execute(sql,[course_name,description, start_date, end_date, total_planned_hours, status,req.params.course_id])
        res.json(success(result.affectedRows))
})



// Delete Course
router.delete("/:course_id", async (req, res) => {
    let connection

    try {
        connection = await db.getConnection()
        await connection.beginTransaction()

        const course_id = req.params.course_id

        // Delete teaching logs
        await connection.execute(
            `DELETE FROM teaching_log
             WHERE schedule_id IN
             (SELECT schedule_id FROM schedules WHERE course_id = ?)`,
            [course_id]
        )

        // Delete schedules
        await connection.execute(
            "DELETE FROM schedules WHERE course_id = ?",
            [course_id]
        )

        // Delete modules
        await connection.execute(
            "DELETE FROM modules WHERE course_id = ?",
            [course_id]
        )

        // Delete course
        const [result] = await connection.execute(
            "DELETE FROM courses WHERE course_id = ?",
            [course_id]
        )

        if (result.affectedRows === 0) {
            await connection.rollback()
            return res.json(error("Course Not Found"))
        }

        await connection.commit()
        res.json(success(result.affectedRows))
    }
    catch (err) {
        if (connection)
            await connection.rollback()

        res.json(error(err.message))
    }
    finally {
        if (connection)
            connection.release()
    }
})

module.exports = router