
const jwt = require('jsonwebtoken');
require('dotenv').config();

const { error } = require('../util/API-response');

// Verify JWT token
const authenticate = (req, res, next) => {

    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
        return res.status(401).json(
            error('Token is required')
        );
    }

    try {
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();

    } catch (err) {
        return res.status(401).json(
            error('Invalid or expired token')
        );
    }
};


// Check user role

const authorize = (...roles) => {
    return (req, res, next) => {

        const userRole = req.user.role?.toLowerCase();

        const allowedRoles = roles.map(role =>
            role.toLowerCase()
        );

        if (!allowedRoles.includes(userRole)) {
            return res.status(403).json(
                error('Access denied')
            );
        }

        next();
    };
};

module.exports = { authenticate, authorize };
