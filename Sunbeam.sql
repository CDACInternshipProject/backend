CREATE DATABASE Sunbeam;

USE Sunbeam;

CREATE TABLE Courses(
course_id INT PRIMARY KEY AUTO_INCREMENT,
course_name VARCHAR(150) NOT NULL,
description TEXT,
start_date DATE,
end_date DATE,
total_planned_hours DECIMAL(8,2),
status ENUM('Ongoing', 'Completed','Upcoming'));

CREATE TABLE Modules(
    module_id INT PRIMARY KEY AUTO_INCREMENT,
    course_id INT NOT NULL,
    module_name VARCHAR(150) NOT NULL,
    description TEXT,
    planned_hours DECIMAL(8,2),
    status ENUM('Ongoing', 'Completed','Upcoming'),
    FOREIGN KEY(course_id)
    REFERENCES courses(course_id)
);
CREATE TABLE users(
    user_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    phone VARCHAR(15), 
    designation VARCHAR(100),
    role ENUM('Admin', 'Staff'),
    status ENUM('Active', 'Inactive')
);

CREATE TABLE Schedules(
    schedule_id INT PRIMARY KEY AUTO_INCREMENT,
    course_id INT NOT NULL,
    module_id INT NOT NULL,
    staff_id INT NOT NULL,
    schedule_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    session_type ENUM('Lecture', 'Practical'),
    topic VARCHAR(250),
    status ENUM('scheduled', 'completed','cancelled'),
    created_by INT,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY(course_id)
    REFERENCES Courses(course_id),

    FOREIGN KEY(module_id)
    REFERENCES Modules(module_id),

    FOREIGN KEY(staff_id)
    REFERENCES users(user_id),

    FOREIGN KEY(created_by )
    REFERENCES users(user_id)

);

CREATE TABLE teaching_log(
    log_id INT PRIMARY KEY AUTO_INCREMENT,
    schedule_id INT NOT NULL,
    staff_id INT NOT NULL,
    topic_covered TEXT,
    actual_start_time TIME,
    actual_end_time TIME,
    hourse_completed DECIMAL(5,2),
    remark TEXT,
    status ENUM('pending', 'aproved','rejected'),
    reveiwed_by INT,
    rejection_reason TEXT,
    reviewed_at TIMESTAMP NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    FOREIGN KEY(schedule_id)
    REFERENCES Schedules(schedule_id),

    FOREIGN KEY(staff_id)
    REFERENCES users(user_id),

    FOREIGN KEY(reveiwed_by)
    REFERENCES users(user_id)

);


INSERT INTO users
(user_id, name, email, password, phone, designation, role, status)
VALUES
(1, 'Saniya Mujawar', 'saniya@gmail.com', 'saniya123', '9876500001', 'Developer', 'Admin', 'Active'),

(2, 'Rahul Patil', 'rahul@gmail.com', 'rahul123', '9876500002', 'Trainer', 'Staff', 'Inactive'),

(4, 'Amit Shah', 'amit@gmail.com', 'amit123', '9876500004', 'Python Trainer', 'Staff', 'Inactive'),

(5, 'Sneha Kulkarni', 'sneha@gmail.com', 'sneha123', '9876500005', 'Web Developer', 'Staff', 'Active'),

(6, 'John Doe', 'john@gmail.com', 'password', '1234567890', 'Developer', 'Staff', 'Active'),

(9, 'pradnya Patil', 'pradnya@gmail.com', 'rahul123', '9876543210', 'Software Developer', 'Staff', 'Active');

INSERT INTO courses
(course_id, course_name, description, start_date, end_date, total_planned_hours, status)
VALUES
(1, 'Full Stack Development', 'MERN Stack Development Course', '2026-12-01', '2027-03-01', 300.00, 'Ongoing'),

(2, 'Java Programming', 'Core Java and Advanced Java', '2027-01-01', '2027-03-30', 200.00, 'Upcoming'),

(3, 'Python Programming', 'Python Programming and Applications', '2026-10-01', '2026-12-15', 150.00, 'Completed'),

(4, 'Data Science', 'Data Analysis and Machine Learning', '2027-02-01', '2027-05-01', 250.00, 'Upcoming'),

(5, 'Web Development', 'HTML CSS JavaScript and Bootstrap', '2026-11-01', '2027-02-01', 180.00, 'Ongoing'),

(6, 'Javascript', 'learn javascript from cratch', '2026-01-01', '2026-02-01', 40.00, 'Upcoming'),

(7, 'MERN', 'LEARN MERN', '2026-01-01', '2026-02-01', 40.00, 'Ongoing'),

(8, 'full stack development', 'learn from stratch', '2026-01-01', '2026-02-01', 40.00, 'Completed'),

(13, 'Full Stack Web Development', 'Learn from scratch', '2026-01-01', '2026-02-01', 40.00, NULL),

(14, 'Full Stack Web Development', 'Learn from scratch', '2026-01-01', '2026-02-01', 40.00, NULL);

INSERT INTO modules
(module_id, course_id, module_name, description, planned_hours, status)
VALUES
(1, 1, 'HTML and CSS', 'Introduction to HTML and CSS', 40.00, 'Completed'),

(2, 1, 'JavaScript', 'JavaScript fundamentals and DOM', 50.00, 'Ongoing'),

(3, 1, 'React JS', 'Frontend development using React', 60.00, 'Upcoming'),

(4, 2, 'Core Java', 'OOP concepts and Java fundamentals', 50.00, 'Ongoing'),

(5, 2, 'Advanced Java', 'JDBC Servlets and JSP', 70.00, 'Upcoming'),

(6, 3, 'Python Basics', 'Variables loops and functions', 40.00, 'Completed'),

(7, 4, 'Machine Learning', 'ML algorithms and model building', 80.00, 'Completed'),

(8, 5, 'Bootstrap', 'Responsive web design using Bootstrap', 30.00, 'Ongoing');

INSERT INTO schedules
(course_id, module_id, staff_id, schedule_date, start_time,
 end_time, session_type, topic, status, created_by)
VALUES

(1, 1, 5, '2026-12-29', '09:00:00', '11:00:00',
 'Lecture', 'Introduction to HTML', 'scheduled', 1),

(1, 1, 6, '2026-12-29', '11:30:00', '13:00:00',
 'Practical', 'HTML Tags and Forms', 'scheduled', 1),

(1, 2, 5, '2026-12-30', '09:00:00', '11:00:00',
 'Lecture', 'JavaScript Fundamentals', 'scheduled', 1),

(1, 2, 6, '2026-12-30', '11:30:00', '13:30:00',
 'Practical', 'JavaScript DOM Manipulation', 'scheduled', 1),

(1, 3, 9, '2026-12-31', '10:00:00', '12:00:00',
 'Lecture', 'Introduction to React JS', 'completed', 1),

(2, 4, 4, '2027-01-01', '09:00:00', '11:00:00',
 'Lecture', 'Core Java and OOP Concepts', 'scheduled', 1),

(2, 5, 4, '2027-01-02', '11:00:00', '13:00:00',
 'Practical', 'JDBC and Database Connectivity', 'cancelled', 1),

(3, 6, 2, '2027-01-03', '09:00:00', '12:00:00',
 'Practical', 'Python Loops and Functions', 'scheduled', 1);


 INSERT INTO teaching_log
(schedule_id, staff_id, topic_covered, actual_start_time,
 actual_end_time, hourse_completed, remark, status,
 reveiwed_by, rejection_reason, reviewed_at)
VALUES

(1, 5, 'HTML Introduction, Basic Tags and HTML Structure',
 '09:00:00', '11:00:00', 2.00,
 'Session completed successfully', 'aproved',
 1, NULL, NOW()),

(2, 6, 'HTML Forms, Input Types and Form Validation',
 '11:30:00', '13:00:00', 1.50,
 'Practical session completed', 'pending',
 NULL, NULL, NULL),

(3, 5, 'JavaScript Variables, Data Types and Operators',
 '09:00:00', '11:00:00', 2.00,
 'Students understood the basic concepts', 'aproved',
 1, NULL, NOW()),

(4, 6, 'DOM Manipulation and JavaScript Events',
 '11:30:00', '13:30:00', 2.00,
 'Practical assignments completed', 'pending',
 NULL, NULL, NULL),

(5, 9, 'React Components and JSX Introduction',
 '10:00:00', '12:00:00', 2.00,
 'Completed all planned topics', 'aproved',
 1, NULL, NOW()),

(6, 4, 'Java Classes, Objects and OOP Concepts',
 '09:00:00', '11:00:00', 2.00,
 'Some concepts need further explanation', 'rejected',
 1, 'Incomplete explanation of inheritance concepts', NOW()),

(7, 4, 'JDBC Connection and Database Operations',
 '11:00:00', '13:00:00', 2.00,
 'Session cancelled', 'pending',
 NULL, NULL, NULL),

(8, 2, 'Python Loops, Functions and Practical Examples',
 '09:00:00', '12:00:00', 3.00,
 'Practical exercises completed successfully', 'aproved',
 1, NULL, NOW());

