// npm run set-passwords  ->  changes the passwords of the Secretary and BHW logins WITHOUT touching any other data.
// Use this on a database that already has records. (`npm run seed` wipes everything.)
//
//   npm run set-passwords                                   secretary -> secretary123, bhw -> bhw123
//   npm run set-passwords -- NewSecretaryPw NewBhwPw        or choose your own
//
// The usernames come from SEED_USERNAME / SEED_BHW_USERNAME (default: secretary and bhw).
import bcrypt from 'bcryptjs'
import { env } from '../config/index.js'
import { connectDB } from '../config/secretaryBhwDb.js'
import { User, sequelize } from '../models/index.js'

const [secretaryPassword = 'secretary123', bhwPassword = 'bhw123'] = process.argv.slice(2)
const accounts = [
  { username: env.seed.username.trim().toLowerCase(), role: 'secretary', password: secretaryPassword },
  { username: env.seedBhw.username, role: 'bhw', password: bhwPassword },
]

try {
  await connectDB()
} catch (err) {
  console.error(`Cannot connect to MySQL (${err.code || err.message}). Open the XAMPP Control Panel, start MySQL, and check the DB_* values in .env.`)
  process.exit(1)
}

let missing = 0
for (const { username, role, password } of accounts) {
  const user = await User.unscoped().findOne({ where: { username } })
  if (!user) {
    console.log(`No "${username}" account found (${role}). Run \`npm run seed:staff\` on a new database, or \`npm run add-bhw\` for the BHW account.`)
    missing += 1
    continue
  }
  await user.update({ passwordHash: await bcrypt.hash(password, 10), active: true })
  console.log(`Password changed for "${username}" (${role}). Log in with: ${username} / ${env.isProd ? '(the password you set)' : password}`)
}
await sequelize.close()
if (missing) process.exitCode = 1
