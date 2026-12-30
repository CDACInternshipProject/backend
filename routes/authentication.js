
const express = require('express');
const router = express.Router();

const db = require('../util/db');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

const { authenticate } = require('../middleware/auth');
const { success, error } = require('../util/API-response');

// 1. SIGNUP

router.post('/signup', async (req, res) => {
    try {
        const {
            name,
            email,
            password,
            phone,
            designation,
            role,
            status
        } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json(
                error('Name, email and password are required')
            );
        }

        const [rows] = await db.execute(
            'SELECT user_id FROM users WHERE email = ?',
            [email]
        );

        if (rows.length > 0) {
            return res.status(409).json(
                error('Email already registered')
            );
        }

        const encPassword = await bcrypt.hash(password, 10);

        const sql = `
            INSERT INTO users
            (name, email, password, phone, designation, role, status)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `;

        const [result] = await db.execute(sql, [
            name,
            email,
            encPassword,
            phone || null,
            designation || null,
            role || 'Staff',
            status || 'Active'
        ]);

        res.status(201).json(success({
            message: 'User registered successfully',
            user_id: result.insertId
        }));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});

// 2. SIGNIN / LOGIN

router.post('/signin', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json(
                error('Email and password are required')
            );
        }

        const sql = 'SELECT * FROM users WHERE email = ?';
        const [rows] = await db.execute(sql, [email]);

        if (rows.length === 0) {
            return res.status(401).json(
                error('Invalid email or password')
            );
        }

        const user = rows[0];

        // Check account status
        if (user.status !== 'Active') {
            return res.status(403).json(
                error('Your account is inactive. Login denied.')
            );
        }

        // Compare password
        const isMatched = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatched) {
            return res.status(401).json(
                error('Invalid email or password')
            );
        }

        // Generate JWT token
        const token = jwt.sign(
            {
                id: user.user_id,
                role: user.role
            },
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        );

        res.json(success({
            message: 'Login successful',
            token: token,
            id: user.user_id,
            name: user.name,
            email: user.email,
            role: user.role
        }));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});



// 3. CHANGE PASSWORD
router.patch('/changepassword', authenticate, async (req, res) => {
    try {
        const { oldPassword, newPassword } = req.body;

        if (!oldPassword || !newPassword) {
            return res.status(400).json(
                error('Both passwords are required')
            );
        }

        const sql = 'SELECT password FROM users WHERE user_id = ?';

        const [rows] = await db.execute(sql, [req.user.id]);

        if (rows.length === 0) {
            return res.status(404).json(error('User not found'));
        }

        const isMatched = await bcrypt.compare(
            oldPassword,
            rows[0].password
        );

        if (!isMatched) {
            return res.status(401).json(
                error('Incorrect old password')
            );
        }

        const encPassword = await bcrypt.hash(newPassword, 10);

        const updateSql = `
            UPDATE users
            SET password = ?
            WHERE user_id = ?
        `;

        await db.execute(updateSql, [
            encPassword,
            req.user.id
        ]);

        res.json(success('Password changed successfully'));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});


// 4. GET USER PROFILE
router.get('/profile', authenticate, async (req, res) => {
    try {
        const sql = `
            SELECT user_id, name, email, phone,
                   designation, role, status
            FROM users
            WHERE user_id = ?
        `;

        const [rows] = await db.execute(sql, [req.user.id]);

        if (rows.length === 0) {
            return res.status(404).json(error('User not found'));
        }

        res.json(success(rows[0]));

    } catch (err) {
        res.status(500).json(error(err.message));
    }
});

module.exports = router;
