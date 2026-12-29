const express = require('express')
const db = require('../util/db')
const{success, error} = require('../util/API-response')
const router = express.Router()


// Get All Modules
router.get("/",async (req,res) =>{
    const sql = "SELECT * FROM modules"
    const[rows] = await db.execute(sql)
        res.json(success(rows))
})


// Insert New Module
router.post("/",async (req,res) =>{
    const sql = "INSERT INTO modules(module_name, course_id, description, planned_hours, status) VALUES (?, ?, ?, ?, ?)"
    const{module_name, course_id, description, planned_hours, status} = req.body
    const[result] = await db.execute(sql,[module_name, course_id, description, planned_hours, status])
        res.json(success(result.affectedRows))
})


//Get Module By course Id
router.get("/:course_id",async (req,res) => {
    const sql = "SELECT * FROM modules WHERE course_id=?"
    const[rows] = await db.execute(sql,[req.params.course_id])
    if(rows[0])
        res.json(success(rows[0]))
    else
        res.json(error("Module Not Found By Given Id"))
})


//Get Module By Module Id
router.get("/:module_id",async (req,res) => {
    const sql = "SELECT * FROM modules WHERE module_id=?"
    const[rows] = await db.execute(sql,[req.params.module_id])
    if(rows[0])
        res.json(success(rows[0]))
    else
        res.json(error("Module Not Found By Given Module Id"))
})


//Update Module By Module Id
// Update Module Status
router.patch("/:module_id", async (req, res) => {
    const sql = "UPDATE modules SET status = ? WHERE module_id = ?"

    const [result] = await db.execute(sql, [
        req.body.status,
        req.params.module_id
    ])

    if (result.affectedRows > 0)
        res.json(success(result.affectedRows))
    else
        res.json(error("Module Not Found"))
})

//Delete Module
// Delete Module
router.delete("/:module_id", async (req, res) => {
    let connection

    try {
        connection = await db.getConnection()
        await connection.beginTransaction()

        const module_id = req.params.module_id

        // Delete teaching logs
        await connection.execute(
            `DELETE FROM teaching_log
             WHERE schedule_id IN
             (SELECT schedule_id FROM schedules WHERE module_id = ?)`,
            [module_id]
        )

        // Delete schedules
        await connection.execute(
            "DELETE FROM schedules WHERE module_id = ?",
            [module_id]
        )

        // Delete module
        const [result] = await connection.execute(
            "DELETE FROM modules WHERE module_id = ?",
            [module_id]
        )

        if (result.affectedRows === 0) {
            await connection.rollback()
            return res.json(error("Module Not Found"))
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