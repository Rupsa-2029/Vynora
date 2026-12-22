# Deployment guide for a private trial

No production accounts are linked by these files. Use a separate preview first. Confirm the selected GitHub owner, Vercel team, project and billing settings. Do not send secret values in chat. Keep the old deployment available until both clients and the replacement backend have passed testing.

## 1. Choose storage and the web origin

- **Single machine**. Use Node 24, run `npm ci`, `npm run web`, then `npm start`. This binds to 127.0.0.1 port 8911 and uses a local database. For a public deployment, terminate HTTPS at a trusted reverse proxy and use a persistent volume with access restricted to the service user.
- **Vercel with libSQL**. Import the repository root on the intended team. Use the included vercel.json with Node 24. The build generates dist and the functions in api serve signaling. Set the server-only `VYNORA_DB_URL` to a shared libSQL HTTPS or libsql URL and `VYNORA_DB_TOKEN` to its database token. Preview and production must have separate credentials and databases. Never use an ephemeral local file on Vercel. An unconfigured database returns 503. The first connection creates the schema. The app does not import old provider data.
- For a no-spend trial, start with local SQLite. Use external infrastructure only if already available within a verified allowance. Do not enable usage overages. Calls poll the database and can quickly consume request, row and network quotas.

### Optional private Blob trial

For a short demo, connect a **private** Vercel Blob store dedicated to the project. Set `VYNORA_STORAGE=blob-trial` for production only and keep `BLOB_READ_WRITE_TOKEN` on the server. Leave both libSQL variables unset. Redeploy from the repository root. Use separate stores and credentials for any preview you enable. Avoid sharing project credentials with untrusted branches.

The server reads fresh private snapshots, runs each request in an isolated SQLite database and commits with an ETag check. The call snapshot is capped at 2 MB and the separate encrypted mailbox snapshot at 6 MB across all users, including metadata. Expired records become unreadable on expiry and are pruned on subsequent writes. A full snapshot returns HTTP 507. Active clients poll every few seconds. Even read-only polling can exhaust the [Hobby allowance](https://vercel.com/docs/vercel-blob/usage-and-pricing). Close idle tabs and monitor usage. This option is intended for occasional demos.

Run `npm test` to exercise conflicts locally. On the deployed site, create a meeting, join from a separate browser profile and end the call. For sustained use, set up libSQL, remove `VYNORA_STORAGE` and redeploy during downtime. Existing contact pairings remain on devices but active calls, queued messages and push subscriptions are not migrated. Re-enable alerts after switching. The configuration checker in section 3 targets libSQL or local SQLite.

## 2. Enable incoming calls

Run `npm run keys` once in a trusted private working directory with the dependencies installed. It creates a mode-0600 file called .env.keys and refuses to overwrite it. Back up the keys safely outside the repository. Do not include this file in any deployment upload.

Set the following server environment variables from secure storage.

| Variable | Value |
| --- | --- |
| VAPID_PUBLIC_KEY | Generated public Web Push key |
| VAPID_PRIVATE_KEY | Matching private Web Push key |
| VAPID_SUBJECT | Operator contact URI such as mailto:admin@example.org |
| TURN_SHARED_SECRET | Same 64-character random hex string used by coturn |
| TURN_URLS | Comma-separated list of the relay URLs below |

Redeploy after editing server variables. Enable alerts separately on each paired browser or installed web app. Web Push delivery uses the device vendor's notification service. The subscription is refreshed on use and expires after 90 days of inactivity. The Android APK uses its own user-enabled polling listener. It requires no messaging-service account. System power management can interrupt it. Force-stopped applications need reopening. The Windows client needs its window open or a separately paired web app for push.

## 3. Run coturn on a reachable Linux machine

Vercel hosts the credential broker. A separate publicly reachable TURN service carries the media. The supplied profile assumes a public IPv4 address or static one-to-one NAT, a DNS name, and a trusted certificate with a private key accessible to coturn. A carrier-grade NAT home connection may not work.

1. Install a maintained coturn package. Set TURN_SHARED_SECRET as above. Set TURN_REALM to the relay hostname, TURN_PUBLIC_IP to the public IPv4, TURN_BIND_IP to the local listening IPv4 if behind NAT, and TURN_CERT and TURN_KEY to absolute certificate-chain and TLS private-key paths.
2. Run `node deploy/turn.mjs /secure/path/turnserver.conf` on the relay. Protect this file as a credential. The script creates a new file only. Review generated quotas, public IP mapping, allowed egress and firewall rules. Grant the service account read access to the config and certificate files.
3. Configure the coturn service to use the resulting file. Open 3478 UDP and TCP, 5349 TCP for TLS, and 49160–49359 UDP for relay allocations. Forward the same ports on a NAT device. Deny relay access to internal networks and cloud metadata at the network firewall as well. Configure certificate renewal and service restart.
4. Use the actual host in the server variable, for example `TURN_URLS=turn:relay.example.org:3478?transport=udp,turn:relay.example.org:3478?transport=tcp,turns:relay.example.org:5349?transport=tcp`. Only temporary credentials reach clients. Never put TURN_SHARED_SECRET into client assets.
5. Run `npm run check:config` with the intended environment loaded. This initializes the schema and checks settings. It does not test DNS or relay reachability. Verify a forced-relay call from two networks before opening access.
6. Protect the trial with operator access controls. The API is capability-based. Anyone who can reach create can request a room and temporary relay credentials. IP throttles and coturn quotas alone cannot prevent distributed abuse. Configure spend limits, request throttling for polling and mailbox reads, traffic alerts, disk quotas and a way to disable relay issuance. Do not expose a public unmetered relay.

## 4. Optional server rooms

Use an existing LiveKit server with TLS and media ports. Run `npm ci --prefix server` and set LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET on the operator workstation. Run `node server/invite.mjs seminar Alice speaker` or `node server/invite.mjs seminar Bob viewer`. Keep each token private. LIVEKIT_MAX_PARTICIPANTS controls new room limits from 2 to 1000, default 120. Benchmark a few publishers and many subscribers on the target deployment first. A limit does not provision capacity.

For encrypted sessions, enter a unique strong shared key of at least 24 characters on every compatible client. Distribute the key outside the meeting. A participant with the key can decrypt shared content. Recreate the room with a fresh key when membership changes. The optional encrypted LiveKit path has not been tested against a live server.

## 5. Native builds

Run `npm run assets` before native builds. Set VYNORA_ORIGIN to the verified HTTPS origin without a trailing slash. A signed Android build refuses to use an unspecified URL. Unsigned build checks and default Windows builds use a reserved invalid host to avoid sending contacts to an earlier account.

Android needs Java 21, ECJ 3.38, Android platform 35 and build tools 35. Set SDK to the directory containing ecj.jar, android-35/android.jar and android-15/ with extracted build tools. `UNSIGNED_ONLY=1 bash build.sh` checks packaging. For a signed APK provide KEYSTORE and KSPASS privately and run `ANDROID_ONLY=1 bash build.sh`. Preserve the 4.0 signing identity for in-place updates. Test notification permission and review Android's foreground service and full-screen intent requirements before publishing.

Windows needs Go 1.24.4 or later and WebView2 on the device. With VYNORA_ORIGIN set, run

```sh
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -buildvcs=false -trimpath -ldflags="-H windowsgui -s -w -X main.origin=$VYNORA_ORIGIN" -o Vynora.exe .
```

## 6. Release and rollback

Run the Node and browser checks, then the physical-device checklist in Test-Report.txt. Keep previous signing material, database backups and the prior deploy available. Pin the production hostname only after the preview has been approved. If checks fail, restore the prior web release and matching clients. Disable new relay credentials if usage is unexpected. Do not switch an active call between incompatible signaling databases.

## References

[Web Push on iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) · [Android foreground services](https://developer.android.com/develop/background-work/services/fgs/service-types) · [Android call notifications](https://developer.android.com/develop/ui/views/notifications/call-style) · [coturn options](https://github.com/coturn/coturn/wiki/turnserver) · [WebRTC security architecture](https://www.rfc-editor.org/rfc/rfc8827.html) · [LiveKit encryption](https://docs.livekit.io/transport/encryption/) · [Vercel Node runtime](https://vercel.com/docs/functions/runtimes/node-js)
