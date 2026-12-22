# Vynora Calls 5.0 beta

[User guide](Start-Here.txt) · [Feature status](FEATURES.md) · [Release checks](Test-Report.txt) · [Deployment](deploy/README.md)

This is a source release for a private trial. Web, Android WebView and Windows WebView2 clients share the meeting UI. Install the matching backend before upgrading clients. The package creates no cloud account or paid resource. A public relay, database, bandwidth and device testing still need an operator.

## Run locally on a laptop

Use Node.js 24, npm, Bash, curl and sha256sum. On Windows run these in Git Bash or WSL. Start in the project folder.

```sh
npm ci
npm run web
npm test
npm start
```

Open http://127.0.0.1:8911 in two **separate browser profiles**. Pair Alice and Bob under Calls & contacts. A second tab in the same profile shares contacts. The local server binds to loopback and keeps a SQLite database in the project folder. Keep the database private. A phone needs a separate HTTPS deployment for camera, microphone and notifications.

## What runs where

- The browser uses same-origin Node APIs for rooms, camera invitations, encrypted message delivery and push registration. The previous external worker and managed relay endpoints have been removed.
- A long-running Node host can use persistent local SQLite. Vercel requires a shared libSQL database. An ephemeral per-instance database cannot coordinate calls.
- Small meetings support four participants for up to four hours. Private calls allow two people. Large rooms use a separate LiveKit server, a limited number of speakers and individual invite tokens.
- Call recordings remain local. Personal messages are encrypted on the device. Contact links are secrets. Keep links, VAPID private keys, signing keys, tokens and database files out of source control.
- The older camera-invite page is a separate one-way WebRTC flow. It has no automatic TURN relay.

## Verification

```sh
npm ci --prefix qa
npm run test:clients
node qa/server.mjs
```

Stop the development server before starting the test server on the same port. See [QA](qa/README.md) for browser checks. Device releases require a verified deployment origin and the owner's signing keys.
