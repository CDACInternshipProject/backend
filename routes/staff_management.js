const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../util/db');
const { authenticate, authorize } = require('../middleware/auth');
const { success, error } = require('../util/API-response');

const router = express.Router();
const adminOnly = [authenticate, authorize('admin')];
const staffSelect = `SELECT user_id, name, email, phone, designation, role, status
                     FROM users WHERE LOWER(role) = 'staff'`;

// POST /staff
router.post('/add', ...adminOnly, async (req, res, next) => {
    try {
        const { name, email, password, phone, designation } = req.body || {};

        if (![name, email, password, phone, designation].every(Boolean)) {
            return res.status(400).json(error('All fields are required'));
        }

        if (password.length < 8) {
            return res.status(400).json(error('Password must contain at least 8 characters'));
        }

        const [existing] = await db.execute(
            'SELECT user_id FROM users WHERE email = ?',
            [email.trim().toLowerCase()]
        );

        if (existing.length) {
            return res.status(409).json(error('Email already registered'));
        }

        const hash = await bcrypt.hash(password, 12);

        const [result] = await db.execute(
            `INSERT INTO users
            (name, email, password, phone, designation, role, status)
            VALUES (?, ?, ?, ?, ?, 'Staff', 'Active')`,
            [name.trim(), email.trim().toLowerCase(), hash, phone, designation]
        );

        res.status(201).json(
            success({ user_id: result.insertId }, 'Staff created successfully')
        );

    } catch (err) {
        next(err);
    }
});

// GET /staff
router.get('/all', ...adminOnly, async (req, res, next) => {
    try {
        const [rows] = await db.execute(staffSelect);
        res.json(success(rows));
    } catch (err) {
        next(err);
    }
});;

// GET /staff/:staffId
router.get('/:staffId', ...adminOnly, async (req, res, next) => {
    try {
        const [rows] = await db.execute(
            `${staffSelect} AND user_id = ?`,
            [req.params.staffId]
        );

        if (!rows.length) {
            return res.status(404).json(error('Staff not found'));
        }

        res.json(success(rows[0]));

    } catch (err) {
        next(err);
    }
});

// PUT /staff/:staffId
router.put('/update/:staffId', ...adminOnly, async (req, res, next) => {
    try {
        const { name, email, phone, designation } = req.body || {};
        if (![name, email, phone, designation].every(Boolean)) {
            return res.status(400).json(error('Name, email, phone and designation are required'));
        }
        const [found] = await db.execute(`${staffSelect} AND user_id = ?`, [req.params.staffId]);
        if (!found.length) return res.status(404).json(error('Staff not found'));
        const [duplicate] = await db.execute(
            'SELECT user_id FROM users WHERE email = ? AND user_id <> ?',
            [email.trim().toLowerCase(), req.params.staffId]
        );
        if (duplicate.length) return res.status(409).json(error('Email already registered'));

        await db.execute(
            'UPDATE users SET name = ?, email = ?, phone = ?, designation = ? WHERE user_id = ?',
            [name.trim(), email.trim().toLowerCase(), phone, designation, req.params.staffId]
        );
        res.json(success(null, 'Staff updated successfully'));
    } catch (err) { next(err); }
});

// PATCH /staff/:staffId/status  { "status": "Active" | "Inactive" }
router.delete('/deactivate/:staffId', ...adminOnly, async (req, res, next) => {
    try {
        const [result] = await db.execute(
            `UPDATE users
             SET status = 'Inactive'
             WHERE user_id = ? AND LOWER(role) = 'staff'`,
            [req.params.staffId]
        );

        if (!result.affectedRows) {
            return res.status(404).json(error('Staff not found'));
        }

        res.json(success(null, 'Staff deactivated successfully'));

    } catch (err) {
        next(err);
    }
});

router.put('/activate/:staffId', ...adminOnly, async (req, res, next) => {
    try {
        const [result] = await db.execute(
            `UPDATE users
             SET status = 'Active'
             WHERE user_id = ? AND LOWER(role) = 'staff'`,
            [req.params.staffId]
        );

        if (!result.affectedRows) {
            return res.status(404).json(error('Staff not found'));
        }

        res.json(success(null, 'Staff reactivated successfully'));

    } catch (err) {
        next(err);
    }
});

module.exports = router;
