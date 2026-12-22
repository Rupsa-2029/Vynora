// Configuration check with database schema initialization for the selected deployment's configuration.
import {database} from '../server/db.js'
import {issueRelay} from '../server/turn.js'
const db=await database()
await db.execute('SELECT 1')
const urls=issueRelay()[0]?.urls||[]
const results={database:true,turn:urls.some(u=>u.startsWith('turn:'))&&urls.some(u=>u.startsWith('turns:')),
 push:!!(process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_SUBJECT)}
console.table(results)
if(!results.turn||!results.push)process.exitCode=1
