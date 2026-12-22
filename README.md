# Vynora Calls · 5.0 beta

Vynora is a WebRTC app for one-to-one voice and video calls, small group meetings and encrypted personal chat. Share a screen, send a voice or video message, or save a recording on your device after everyone agrees.

[Open the web app](https://vynora-neon.vercel.app) · [User guide](Start-Here.txt) · [Feature status](FEATURES.md) · [Test report](Test-Report.txt) · [Deployment guide](deploy/README.md)

## What you can do

- **Talk across languages.** A speaker can share live captions. On supported devices, a listener can translate them, for example from Bengali to Hindi, and hear the translated text read aloud.
- **Call a trusted contact.** Pair using a private link, enable incoming call alerts on compatible devices and transfer an active call with a one-time code.
- **Meet in a small group.** Invite up to four people in total, share a screen and split into two breakout groups.

The web app, Android WebView and Windows WebView2 clients share the same meeting interface. The hosted beta uses private Vercel Blob storage for small trials. Free usage limits can interrupt calls and chat. Calls across restrictive networks may need a TURN relay, which the demo does not provide. Check the [feature status](FEATURES.md) for browser, device and server requirements.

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
- A long-running Node host can use persistent local SQLite. For regular Vercel use, configure a shared libSQL database. For short demos, the opt-in private Blob backend coordinates calls across instances.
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
