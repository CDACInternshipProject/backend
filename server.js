
const express = require('express')
const dotenv = require('dotenv')
dotenv.config()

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
