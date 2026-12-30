require('dotenv').config();
const bcrypt = require('bcrypt');
const db = require('../util/db');

async function main() {
    const [users] = await db.execute('SELECT user_id, password FROM users');
    for (const user of users) {
        // bcrypt hashes start with $2a$, $2b$ or $2y$. Do not hash them twice.
        if (/^\$2[aby]\$/.test(user.password || '')) continue;
        const hash = await bcrypt.hash(String(user.password), 12);
        await db.execute('UPDATE users SET password=? WHERE user_id=?', [hash, user.user_id]);
        console.log(`Password hash updated for user_id ${user.user_id}`);
    }
    console.log('Password migration completed.');
}

main().catch(err => {
    console.error(err);
    process.exitCode = 1;
}).finally(async () => {
    await db.end();
});
