const express = require('express')
const router = express.Router()

const db = require('../util/db')
const bcrypt = require('bcrypt')
const { success, error } = require('../util/API-response')

// SIGNUP
router.post('/signup', async (req, res) => {
    try {
        const { name, email, password, phone, designation } = req.body

        if (!name || !email || !password) {
            return res.json(error("Name, email and password are required"))
        }

        // Check whether email already exists
        const sql1 = "SELECT user_id FROM users WHERE email=?"
        const [rows] = await db.execute(sql1, [email])

        if (rows.length > 0) {
            return res.json(error("Email already registered"))
        }

        // Hash new password
        const encPassword = await bcrypt.hash(password, 10)

        // Insert new user
        const sql2 = `
            INSERT INTO users
            (name, email, password, phone, designation, role)
            VALUES (?, ?, ?, ?, ?, ?)
        `

        const [result] = await db.execute(sql2, [
            name,
            email,
            encPassword,
            phone || null,
            designation || null,
            'staff'
        ])

        res.json(success({
            message: "User registered successfully",
            user_id: result.insertId
        }))

    } catch (err) {
        res.json(error(err.message))
    }
})

module.exports = router