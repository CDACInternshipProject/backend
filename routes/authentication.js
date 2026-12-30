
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
            designation
        } = req.body || {};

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
            'Staff',
            'Active'
        ]);

        res.status(201).json(success({
            message: 'User registered successfully',
            user_id: result.insertId
        }));

    } catch (err) {
        console.error(err);
        res.status(500).json(error('Signup failed'));
    }
});


// 2. SIGNIN / LOGIN

router.post('/signin', async (req, res) => {
    try {
        const { email, password } = req.body || {};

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

        // Check whether password is bcrypt hashed
        const isHashed = /^\$2[aby]\$\d{2}\$/.test(user.password);

        let isMatched = false;

        if (isHashed) {

            // Compare bcrypt password
            isMatched = await bcrypt.compare(
                password,
                user.password
            );

        } else {

            // Support existing plain-text passwords temporarily
            isMatched = password === user.password;

            // Convert old password to bcrypt hash after successful login
            if (isMatched) {

                const hashedPassword = await bcrypt.hash(password, 10);

                await db.execute(
                    'UPDATE users SET password = ? WHERE user_id = ?',
                    [hashedPassword, user.user_id]
                );
            }
        }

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
            {
                expiresIn: '1h'
            }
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
        console.error(err);
        res.status(500).json(error('Login failed'));
    }
});


// 3. CHANGE PASSWORD

router.patch('/changepassword', authenticate, async (req, res) => {
    try {
        const { oldPassword, newPassword } = req.body || {};

        if (!oldPassword || !newPassword) {
            return res.status(400).json(
                error('Both passwords are required')
            );
        }

        const sql = `
            SELECT password FROM users
            WHERE user_id = ?
        `;

        const [rows] = await db.execute(
            sql,
            [req.user.id]
        );

        if (rows.length === 0) {
            return res.status(404).json(
                error('User not found')
            );
        }

        const storedPassword = rows[0].password;

        const isHashed = /^\$2[aby]\$\d{2}\$/.test(storedPassword);

        let isMatched;

        if (isHashed) {
            isMatched = await bcrypt.compare(
                oldPassword,
                storedPassword
            );
        } else {
            isMatched = oldPassword === storedPassword;
        }

        if (!isMatched) {
            return res.status(401).json(
                error('Incorrect old password')
            );
        }

        const encPassword = await bcrypt.hash(
            newPassword,
            10
        );

        const updateSql = `
            UPDATE users
            SET password = ?
            WHERE user_id = ?
        `;

        await db.execute(updateSql, [
            encPassword,
            req.user.id
        ]);

        res.json(success(
            'Password changed successfully'
        ));

    } catch (err) {
        console.error(err);
        res.status(500).json(error('Password change failed'));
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

        const [rows] = await db.execute(
            sql,
            [req.user.id]
        );

        if (rows.length === 0) {
            return res.status(404).json(
                error('User not found')
            );
        }

        res.json(success(rows[0]));

    } catch (err) {
        console.error(err);
        res.status(500).json(error('Unable to fetch profile'));
    }
});


module.exports = router;
