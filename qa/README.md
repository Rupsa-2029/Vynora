# Regression tests

Run `npm ci`, `npm run web`, `npm test`, `npm ci --prefix qa` and `npm run test:clients` with Node 24 at the repository root. The last suite uses four simulated peers. The Web Push test stubs out notification delivery.

For Chromium, use Python with Playwright installed. Set CHROMIUM to the local executable path if needed. The tests use fake media and isolated browser contexts. Run only in a disposable environment.

```sh
node qa/server.mjs
```

In another terminal, with the same localhost network namespace, run

```sh
python qa/browser.py
python qa/calls.py
python qa/effects.py
python qa/v5.py
```

The lab server binds to 127.0.0.1 port 8911 and uses an in-memory libSQL database. The v5 test uses ffprobe when available to inspect both streams in a downloaded recording. The translation API and voice output are simulated for deterministic language routing.

To test the broker with a separate test coturn service, load TURN_SHARED_SECRET and TURN_URLS in the server process before startup. Run `FORCE_RELAY=1 python qa/v5.py`. This forces all three clients through the relay and asserts the selected ICE path for both ends of the initial video call. Keep any loopback-only test permissions isolated from production. Older LAB_RELAY overrides in other tests expect a different disposable manual credential setup.

An expected 410 from an old session during transfer or after hangup demonstrates revocation. No test here establishes physical-device compatibility, carrier handover or production capacity.
