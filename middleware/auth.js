const jwt = require('jsonwebtoken')
require('dotenv').config()

const { error } = require('../util/API-response')

const authenticate = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1]

    if (!token) {
        return res.json(error("Token is required"))
    }

    try {
        req.user = jwt.verify(token, process.env.JWT_SECRET)
        next()
    } catch (err) {
        return res.json(error("Invalid or expired token"))
    }
}

const authorize = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.json(error("Access denied"))
        }

        next()
    }
}

module.exports = { authenticate, authorize }