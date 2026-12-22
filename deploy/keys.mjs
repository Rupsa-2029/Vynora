import {generateVAPIDKeys} from 'web-push'
import {randomBytes} from 'node:crypto'
import {writeFileSync} from 'node:fs'
const keys=generateVAPIDKeys()
writeFileSync('.env.keys',[
 'VAPID_PUBLIC_KEY='+keys.publicKey,
 'VAPID_PRIVATE_KEY='+keys.privateKey,
 'TURN_SHARED_SECRET='+randomBytes(32).toString('hex'),''
].join('\n'),{mode:0o600,flag:'wx'})
console.log('Created .env.keys privately. Keep it outside source control and back up securely.')
