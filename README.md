<p align="center">
  <img src="client/public/purlway-mark.svg" alt="Purlway woven conversation mark" width="72" />
</p>
<h1 align="center">Purlway</h1>
<p align="center"><em>Team chat, in flow.</em></p>
<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#using-purlway">Using Purlway</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#checks">Checks</a> ·
  <a href="#project-layout">Project layout</a>
</p>

Purlway is a realtime team chat app. Start in `#general`, create a room for a project, or join your teammates with a room name and password. Pin the rooms you use most and catch up on anything you missed.

The React client uses Vite and Socket.IO. The Node.js server uses Express, signed sessions, and optional MongoDB storage.

## Quick start

Use Node.js 24 and npm. Run the API and client in separate terminals from the repository root.

**1. Start the API**

```sh
cd server
npm ci
cp .env.example .env
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env` for the copy step. Keep an existing `.env` if you already have one. The development server listens on [localhost:5000](http://localhost:5000). For a temporary local workspace, leave `MONGO_URI` unset.

**2. Start the client**

```sh
cd client
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173), choose **Register**, then select **general** or create a room. A new username needs 3–20 letters, numbers or underscores. Account passwords need at least 6 characters. Room passwords need at least 4. Both have a 72-byte limit.

## Using Purlway

| Goal | How |
| --- | --- |
| Organize rooms | Select a star to pin a room. Search the directory by name or switch between **All**, **Pinned** and **Drafts**. |
| Invite teammates | Share a locked room’s name and password, or open **Members** as its creator to add an existing username directly. |
| Check presence | Select the online count in the room header. It opens **Online now** in `#general` and **Members** in a project room. Multiple tabs count as one person. |
| Compose a message | Use the toolbar for bold, italics, inline code, quotes and emoji. The 1,000-character limit includes any quoted reply. |
| Revisit a conversation | Search text and usernames in the latest 100 messages. **Catch up** shows recent highlights by person and 84 days of activity in UTC. Select a highlight to jump to the message. |
| Respond to a message | Hover, focus or open the message menu to copy, quote or react. Canceling a quote keeps the text you typed. |
| View a shared image | Check the source host, select **Load image**, then select the preview to enlarge it. Press Esc or select the full-size image to return. |
| Leave a room | Use the account menu or the directory and confirm. Creators stay in their own rooms, and everyone stays in `#general`. |

The Studio layout keeps **Catch up** beside chat on wide screens. On smaller screens it opens over the conversation. On phones, tap the back arrow to switch rooms or **Back to chat** to resume. The interface follows your device’s reduced motion setting.

Switching rooms keeps drafts in the current tab. Reloading, signing out or losing room access discards them. Pinned rooms, read positions and the desktop **Catch up** preference are saved per account in browser storage when available. If delivery is unconfirmed, check the room before resending.

### Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl / ⌘ + K | Open or close the command palette |
| Ctrl / ⌘ + Shift + F | Find recent messages in the open room |
| Enter / Shift + Enter in search | Move to the older / newer result |
| Enter / Shift + Enter in the composer | Send / insert a new line |
| Ctrl / ⌘ + B or I | Format selected text as bold or italic |
| Arrow keys in the activity chart | Move one day vertically or one week horizontally |
| Esc | Close the active dialog, reaction picker or focused search field |

## Configuration

Set server options in `server/.env`. Use a private random `JWT_SECRET` before exposing the API. Production rejects missing, blank and known placeholder values. Development generates a temporary key if no valid key is set.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5000` | HTTP and Socket.IO port |
| `CLIENT_URL` | `http://localhost:5173` | Allowed browser origin |
| `JWT_SECRET` | Unset | Signing key for seven-day sessions |
| `MONGO_URI` | Unset | MongoDB connection string for persistent storage |
| `RATE_LIMIT_MAX` | `20` | Failed login, registration and room-join attempts per IP in 15 minutes |
| `TRUST_PROXY` | Unset | Trusted proxy hop count when deployed behind a proxy |

Set `VITE_SERVER_URL` in `client/.env` when the API address differs from `http://localhost:5000`. Set it before building the client. Vite generates `dist/_headers` with the corresponding HTTP and WebSocket origins. Apply equivalent headers on hosts that ignore this file.

### Storage and upgrades

| Mode | Behavior |
| --- | --- |
| No database configured | The server holds accounts, rooms, activity and up to 100 messages per room in memory. Restarting clears these and expires memory-only sessions. |
| MongoDB connected | Accounts, memberships, messages and reactions persist. The chat loads the latest 100 messages. Recap counts can cover a longer absence. |
| MongoDB configured but unavailable | Storage operations report errors. The server retries the initial connection and keeps stored data separate from temporary workspaces. |

`GET /` reports that the API process is running. `GET /ready` returns 200 when storage is usable and 503 while a configured database is unavailable.

Deploy the server and client together. The new composer waits for room and message confirmations. Use a MongoDB version supported by the installed Mongoose driver with aggregation pipeline updates for reactions. The schema adds indexes for room membership and stable message ordering. Existing accounts and room records need no manual conversion. New registrations reserve the username `system`.

Run a single server process for live presence and removal events. The current Socket.IO adapter, online list and rate limits are local to the process.

## Checks

| Scope | Working directory | Command |
| --- | --- | --- |
| API and socket handlers | `server/` | `npm test` |
| Production build | `client/` | `npm run build` |
| Desktop and mobile browser journeys | `client/` | `npx playwright install chromium` then `npm run test:e2e` |

Install dependencies in both directories with `npm ci` first. The API suite uses memory-only storage. Browser journeys use separate local services on ports 5017 and 5174. The repository’s CI workflow runs the API suite and client build.

## Project layout

| Area | Start here |
| --- | --- |
| Sign-in and navigation | [App](client/src/App.jsx) · [AuthScreen](client/src/components/AuthScreen.jsx) · [RoomHub](client/src/components/RoomHub.jsx) |
| Conversation | [Chat](client/src/components/Chat.jsx) · [Composer](client/src/components/Composer.jsx) · [MessageRow](client/src/components/MessageRow.jsx) |
| Controls | [Command palette](client/src/components/CommandPalette.jsx) · [Members](client/src/components/MembersPanel.jsx) · [Recap](client/src/components/CatchUpPanel.jsx) |
| Client connections | [REST requests](client/src/lib/auth.js) · [Socket connection](client/src/hooks/useSocket.js) |
| HTTP and access | [Entry point](server/index.js) · [Routes](server/app.js) · [Accounts](server/auth.js) · [Rooms](server/rooms.js) |
| Live messages and storage | [Events](server/socket.js) · [Messages](server/messages.js) · [Activity](server/stats.js) · [Database](server/db.js) |

See the [brand guide](BRAND.md) for the design system and the [security audit archive](SECURITY_AUDIT.md) for the historical GitChat review and its original scope.
