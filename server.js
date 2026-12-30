
require('dotenv').config();

const express = require('express');

const app = express();

// Import middleware
const { error } = require('./util/API-response');

// Import all routes
const healthRouter = require('./routes/server_health_check');
const authRouter = require('./routes/authentication');
const staffRouter = require('./routes/staff_management');
const courseRouter = require('./routes/course_management');
const moduleRouter = require('./routes/module_management');
const dailyScheduleRouter = require('./routes/daily_schedule_management');
const weeklyScheduleRouter = require('./routes/weekly_schedule_management');
const teachingLogRouter = require('./routes/teaching_log_management');

// Middleware
app.use(express.json());

// Public routes
app.use('/health', healthRouter);
app.use('/auth', authRouter);

// Protected routes
app.use('/staff', staffRouter);
app.use('/courses', courseRouter);
app.use('/modules', moduleRouter);
app.use('/daily-schedules', dailyScheduleRouter);
app.use('/schedule/weekly', weeklyScheduleRouter);
app.use('/teaching-logs', teachingLogRouter);

// Route not found
app.use((req, res) => {
    return res.status(404).json(error('Route not found'));
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Server Error:', err);

    return res.status(err.status || 500).json(
        error(err.message || 'Internal Server Error')
    );
});

// Start server
const PORT = process.env.PORT || 4444;

app.listen(PORT, () => {
    console.log(`Server started successfully at http://localhost:${PORT}`);
});
