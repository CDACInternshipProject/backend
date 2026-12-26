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
