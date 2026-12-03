# Safe Haven

A privacy-first video session and scheduling tool for non-profits offering trauma-informed mental health and crisis support.

## Background

Safe Haven started as a solo UX case study I did from **January to April 2025**: user research with 30 support professionals, personas, business modelling, and a Figma MVP. You can read it at [deepkhushibaidwan.com/portfolio/safe-haven](https://deepkhushibaidwan.com/portfolio/safe-haven/).
In **October 2025**: I built a web-based React app.

In **December 2026** I published it on GitHub.

> **Status: prototype.** It hasn't had a security review. Don't use it for real sessions yet.

## Who uses it

- **Support workers** (registered social workers, peer support workers, counsellors) sign up with their real name, get **verified**, then host sessions.
- **People getting support** stay anonymous. They open an invite link with no account, appear under an alias, and can add a private name that only they see.

## What's inside

- **Worker verification**: workers submit their role, organisation and registration or certificate number. A reviewer checks it against the public register and approves or declines it at `/#/admin`. Only verified workers can create sessions. The registration number and work email are deleted once the reviewer decides.
- **Real video calls**: WebRTC, peer to peer. The server only passes connection details between the two browsers. Audio and video never touch it.
- **Avatar face**: your camera shows your body and room, but your face is covered by a live avatar that copies your expressions and lip-syncs as you talk. It's drawn on your device before anything is sent. If your face can't be found, only the avatar is sent, never the raw frame.
- **Anonymous booking**: invite links with 8-character codes. Only one person can use a link at a time.
- **Privacy**: emails are stored only as a keyed hash, there's an auto-delete timer for ended sessions, and "Wipe everything" deletes the account.
- **Quick exit**: on every screen, instantly swaps to a neutral page.

## Tech

- **App**: React 19, TypeScript, Vite, React Router, plain CSS, system fonts
- **Face tracking**: MediaPipe Face Landmarker, self-hosted, runs on the device
- **Server**: Node 24 (runs TypeScript directly), Express 5, `ws` for WebRTC signalling, JSON-file storage in `server/data/` (gitignored)

## Run it

```bash
npm install
npm run dev
```

This starts the API on port 8787 and the app on http://localhost:5173. On first run the server generates `SERVER_SECRET` and `ADMIN_TOKEN` and saves them in `.env.local`, which is gitignored. See `.env.example` for every setting.

To try a full call on one computer:

1. Create a worker account.
2. Submit verification.
3. Approve it at `/#/admin` using the `ADMIN_TOKEN`.
4. Start an instant session.
5. Open the invite link in a second tab.

## Calls across different networks

By default no STUN or TURN server is set, so no third party learns that a call is happening. That works on the same machine or network. For calls over the internet, set `VITE_ICE_SERVERS` to a STUN or TURN server.

Peer-to-peer calls reveal each person's IP address to the other. To hide it, run your own TURN server (e.g. coturn) and set `VITE_ICE_RELAY_ONLY=true`.

## Production

`npm run build && npm start` serves the app and API together from one Node server. GitHub Pages can host the frontend only. It then needs `VITE_API_URL` pointing at a running server, and that server needs `ALLOWED_ORIGINS` set to the Pages address.
