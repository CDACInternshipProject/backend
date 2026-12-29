const express = require('express')
require('dotenv').config()

const loginRouter = require('./middleware/login')
const authenticationRouter = require('./routes/authentication')
const courseRouter = require('./routes/course_management')

const app = express()

// Middleware
app.use(express.json())

// Routes
app.use('/users', loginRouter)
app.use('/users', authenticationRouter)
//app.use('/courses', courseRouter)

// Error handling middleware
app.use((err, req, res, next) => {
    console.log("ERROR:", err)
    res.status(500).json({
        status: 'error',
        message: err.message
    })
})

// Start server
app.listen(process.env.PORT, () => {
    console.log(`Server started at port ${process.env.PORT}`)
})