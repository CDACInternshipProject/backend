<<<<<<< HEAD
<<<<<<< HEAD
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
=======

=======
>>>>>>> be071dd (course and modules management)
const express = require('express')
const dotenv = require('dotenv')
dotenv.config()

<<<<<<< HEAD
//const usersRouter = require('./routes/users')
//const courseRouter = require('./routes/course')
//const moduleRouter = require('./routes/module')
const weeklyScheduleRouter = require('./routes/weekly_schedule_management')
const teachingLogRouter = require('./routes/teaching_log_management')

const app = express()

app.use(express.json())

//app.use('/users', usersRouter)
//app.use('/course', courseRouter)
//app.use('/module', moduleRouter)
app.use('/schedule/weekly', weeklyScheduleRouter)
app.use('/teaching-log', teachingLogRouter)

app.listen(process.env.PORT, '0.0.0.0', (err) => {
    console.log(`Server started at port ${process.env.PORT}`)
})
>>>>>>> da5603af132adf9e71c45681726dff4674a886a4
=======
const coursesRouter = require('./routes/course_management')
const modulesRouter = require('./routes/module_management')

const app = express()
app.use(express.json())

app.use("/courses",coursesRouter)
app.use("/modules",modulesRouter)

app.listen(process.env.PORT,() =>{
    console.log(`server started at port ${process.env.PORT}`)
})
>>>>>>> be071dd (course and modules management)
