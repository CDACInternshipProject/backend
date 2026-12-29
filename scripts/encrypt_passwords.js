const db = require('../util/db')
const bcrypt = require('bcrypt')

async function encryptPasswords() {
    try {
        const sql = "SELECT user_id, password FROM users"
        const [rows] = await db.execute(sql)

        for (const user of rows) {

            // Skip passwords that are already bcrypt hashed
            if (user.password.startsWith('$2')) {
                continue
            }

            const encPassword = await bcrypt.hash(user.password, 10)

            const updateSql = "UPDATE users SET password=? WHERE user_id=?"

            await db.execute(updateSql, [
                encPassword,
                user.user_id
            ])
        }

        console.log("Existing passwords encrypted successfully")

    } catch (err) {
        console.log("Error:", err.message)
    } finally {
        await db.end()
    }
}

encryptPasswords()