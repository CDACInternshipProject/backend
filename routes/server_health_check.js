const express = require('express');
const db = require('../util/db');
const { success, error } = require('../util/API-response');
const router = express.Router();

router.get('/test', (req, res) => {
    res.json(success({ server: 'running' }, 'Server started successfully'));
});

router.get('/health', async (req, res, next) => {
    try {
        await db.query('SELECT 1');
        res.json(success({ server: 'running', database: 'connected' }));
    } catch (err) {
        next(err);
    }
});

module.exports = router;
