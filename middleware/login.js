const express = require('express')
const router = express.Router()

const db = require('../util/db')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcrypt')
require('dotenv').config()
const {authenticate,authorize}=require('./auth')
const { success, error } = require('../util/API-response')

// SIGNIN / LOGIN
router.post('/signin', async (req, res) => {
    try {
        const { email, password } = req.body

        const sql = "SELECT * FROM users WHERE email=?"
        const [rows] = await db.execute(sql, [email])

        if (rows.length === 0) {
            return res.json(error("Invalid email or password"))
        }

        const user = rows[0]
        if (user.status !== 'active') {
            return res.json(error("Your account is inactive. Login denied."))
        }
        const isMatched = await bcrypt.compare(
            password,
            user.password
        )

        if (!isMatched) {
            return res.json(error("Invalid email or password"))
        }

        const token = jwt.sign(
            { id: user.user_id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        )

        res.json(success({
            token,
            id: user.user_id,
            name: user.name,
            email: user.email
        }))

    } catch (err) {
        res.json(error(err.message))
    }

    
})
router.patch('/changepassword', authenticate, async (req, res) => {
    try {
        const { oldPassword, newPassword } = req.body

        if (!oldPassword || !newPassword) {
            return res.json(error("Both passwords are required"))
        }

        const sql = "SELECT password FROM users WHERE user_id=?"
        const [rows] = await db.execute(sql, [req.user.id])

        if (rows.length === 0) {
            return res.json(error("User not found"))
        }

        const isMatched = await bcrypt.compare(
            oldPassword,
            rows[0].password
        )

        if (!isMatched) {
            return res.json(error("Incorrect old password"))
        }

        const encPassword = await bcrypt.hash(newPassword, 10)

        const updateSql = "UPDATE users SET password=? WHERE user_id=?"
        const [result] = await db.execute(updateSql, [
            encPassword,
            req.user.id
        ])

        res.json(success("Password changed successfully"))

    } catch (err) {
        res.json(error(err.message))
    }
})

// PROFILE
router.get('/profile', authenticate, async (req, res) => {
    try {
        const sql = "SELECT * FROM users WHERE user_id=?"
        const [rows] = await db.execute(sql, [req.user.id])

        if (rows.length === 0) {
            return res.json(error("User not found"))
        }

        const user = { ...rows[0], password: "************" }
        res.json(success(user))

    } catch (err) {
        res.json(error(err.message))
    }
})

module.exports = router