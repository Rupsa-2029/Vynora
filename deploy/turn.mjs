// Run on the relay host. Never print the shared secret or put it in a public image.
import {writeFileSync,readFileSync} from 'node:fs'
import {isIPv4} from 'node:net'
const {TURN_REALM:realm,TURN_PUBLIC_IP:external,TURN_BIND_IP:bind=external,TURN_CERT:cert,TURN_KEY:key,TURN_SHARED_SECRET:secret}=process.env
if(!isIPv4(external)||!isIPv4(bind)||!/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/i.test(realm||''))throw Error('Check TURN_REALM, TURN_PUBLIC_IP and TURN_BIND_IP.')
if(!/^[0-9a-f]{64}$/.test(secret||''))throw Error('Use the same 32 random hex-encoded bytes in the broker and coturn.')
for(const file of [cert,key]){
 if(!file||!/^\/[\w./-]+$/.test(file)||!readFileSync(file).length)throw Error('TURN_CERT and TURN_KEY must be readable absolute paths.')
}
const config=[
 'listening-port=3478','tls-listening-port=5349','listening-ip='+bind,'relay-ip='+bind,
 'external-ip='+external+(bind===external?'':'/'+bind),'realm='+realm,
 'fingerprint','use-auth-secret','static-auth-secret='+secret,'cert='+cert,'pkey='+key,
 'min-port=49160','max-port=49359','total-quota=120','user-quota=8',
 'max-bps=1500000','bps-capacity=50000000','stale-nonce=600',
 'no-cli','no-tlsv1','no-tlsv1_1','no-multicast-peers','no-tcp-relay','no-software-attribute',
 // This profile only relays to public IPv4 peers.
 'denied-peer-ip=::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
 ...['0.0.0.0-0.255.255.255','10.0.0.0-10.255.255.255','100.64.0.0-100.127.255.255',
 '127.0.0.0-127.255.255.255','169.254.0.0-169.254.255.255','172.16.0.0-172.31.255.255',
 '192.0.0.0-192.0.0.255','192.168.0.0-192.168.255.255','198.18.0.0-198.19.255.255',
 '224.0.0.0-255.255.255.255'].map(value=>'denied-peer-ip='+value)
]
writeFileSync(process.argv[2]||'turnserver.conf',config.join('\n')+'\n',{mode:0o600,flag:'wx'})
console.log('Created a private coturn configuration. Check ownership before starting coturn.')
