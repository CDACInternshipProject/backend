<<<<<<< HEAD
<<<<<<< HEAD
const mysql = require('mysql2/promise')
const dotenv = require('dotenv')
dotenv.config()
=======
const mysql = require('mysql2/promise')
const dotenv = require('dotenv')
>>>>>>> be071dd (course and modules management)

const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_APPDB,
<<<<<<< HEAD
    connectionLimit:10,
    waitForConnections:true,
    allowPublicKeyRetrieval:true
})

module.exports = db
=======
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306,
    connectionLimit: 10
});

module.exports = db;
>>>>>>> da5603af132adf9e71c45681726dff4674a886a4
=======
    connectionLimit: 10,
    waitForConnections: true,
    allowPublicKeyRetrieval: true
})

module.exports = db
>>>>>>> be071dd (course and modules management)
