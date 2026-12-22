# Vynora 5.0 beta feature status

“Local” means exercised in a lab. “Conditional” means a configured server, compatible browser or device is still required. No public production capacity is certified.

| Priority | Feature | Status and boundary |
| --- | --- | --- |
| 1 | Production TURN | Local coturn relayed audio and video with broker-issued credentials. Production host, DNS, TLS, abuse monitoring and outside-network tests remain. |
| 2 | Closed-window calls | Web Push service worker with VAPID and an Android foreground listener. Simulated push events passed. Actual OS delivery and lock-screen audio answering need device tests. |
| 3 | Phone OTP | Pending. No SMS provider or phone-number identity verification. |
| 4 | Automatic contact discovery | Pending. Pair links and the existing permission-based name picker remain. No address book is uploaded. |
| 5 | 100–1,000 participants | Optional LiveKit mode. A configurable room ceiling and speaker/viewer roles do not prove throughput. No SFU cluster or load test supplied. |
| 6 | End-to-end encryption | Direct WebRTC media has a manual fingerprint comparison. Personal messages use TweetNaCl secretbox with a separate shared pairing key. Optional LiveKit encryption is untested. No independent security audit, verified phone identity or key rotation. |
| 7 | Background calling and PiP | Android and browser PiP paths are conditional. Leaving the Android activity outside PiP normally mutes media. Background ringing is separate. |
| 8 | Network switching | Network changes can trigger a bounded ICE restart. Real Wi-Fi to carrier switching remains untested. |
| 9 | Natural enhancement | Local face detector plus subtle blur and brightness inside the face region. Tested with a synthetic feed. Appearance on actual faces needs review. |
| 10 | Translation | Opt-in speaker captions, on-device translation and synthesized speech. Bengali to Hindi routing tested with a mock. Language packs, voices and recognition vary. |
| 11 | Cloud recording | Pending. Consent-based local recordings and device save/share controls are available. No server copy. |
| 12 | Personal chat and media | Encrypted text, photos, audio and video. Seven-day retention, 1.2 MB attachments, 24 MB of encoded packets per thread with libSQL. The hosted demo has a smaller 6 MB shared mailbox limit including metadata. |
| 13 | Online compiler | Isolated local QuickJS runner with time and memory limits. C++, Java and Python remain editor-only. |
| 14 | Breakouts | Two groups within a direct meeting. Server-side membership and signaling isolation tested. |
| 15 | iPhone | Home Screen web app with conditional Web Push. No native iOS binary, CallKit integration or physical iPhone test. |

## Other requested call features

| Feature | Scope |
| --- | --- |
| Local recording | Either side in a two-person call, host in a locked direct meeting. Everyone must consent. Up to ten minutes in memory. |
| Audio and video voicemail | Record, review and send from a 5.0 contact thread, including after an unanswered call. |
| Watch and listen together | Same local file on each device. Timing and controls travel over the call. No media streaming service or DRM integration. |
| Live reactions | Animated emoji and reduced-motion mode. |
| Scheduling and reminders | Contact-specific title, calendar link and downloadable iCalendar alarm. |
| Remote camera switching | One explicit approval per flip, limited to an active personal video camera. |
| Bluetooth | Device output selection on compatible browsers and Android communication devices. |
| Multi-device ringing | Private same-side pairing and first-answer-wins server logic. |
| Handoff | One-time transfer between clients. Private call transfer tested with three browser contexts. |
