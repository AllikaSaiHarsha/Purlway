<p align="center">
  <img src="client/public/purlway-mark.svg" alt="Purlway woven conversation mark" width="72" />
</p>
<h1 align="center">Purlway</h1>
<p align="center"><em>Team chat, in flow.</em></p>
<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/studio.md">Studio tour</a> ·
  <a href="#using-purlway">Using Purlway</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#checks">Checks</a> ·
  <a href="#project-layout">Project layout</a>
</p>

Purlway is a real-time team chat app. Start in `#general`, create a project room or join your teammates with a room name and password. In the Studio workspace, pin rooms, pick up unfinished replies and jump from a recap to the original conversation.

[![Purlway Studio with pinned rooms, a conversation about cover artwork and Catch up open beside it](docs/studio/desktop.png)](docs/studio.md)

[Tour Studio on desktop and mobile](docs/studio.md) · [Keyboard shortcuts](#keyboard-shortcuts) · [Storage and upgrades](#storage-and-upgrades)

The React client uses Vite and Socket.IO. The Node.js server uses Express, signed sessions, and optional MongoDB storage.

## Quick start

Use Node.js 24 and npm, matching the [CI workflow](.github/workflows/ci.yml). Start each terminal in the repository root. The default setup needs no database or environment files.

> **Temporary storage** — When `MONGO_URI` is unset, restarting the API clears accounts, rooms and messages. This includes automatic restarts after server edits. To keep data, [configure MongoDB](#configuration) before creating accounts.

**1. Start the API**

```sh
cd server
npm ci
npm run dev
```

Check [localhost:5000/ready](http://localhost:5000/ready). A ready server returns `{"status":"ready"}`. Both temporary storage and a connected database can return this response.

**2. Start the client**

```sh
cd client
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173), choose **Register**, then select **general** or **Create or join**. A new username needs 3–20 letters, numbers or underscores. Account passwords need at least 6 characters. New room passwords need at least 4. Both have a 72-byte limit.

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
| ↑ / ↓ then Enter in the command palette | Highlight a room or action and select it |
| Ctrl / ⌘ + Shift + F | Find recent messages in the open room |
| Enter / Shift + Enter in search | Move to the older / newer result |
| Enter / Shift + Enter in the composer | Send / insert a new line |
| Ctrl / ⌘ + B or I | Format selected text as bold or italic |
| Arrow keys in the activity chart | Move one day vertically or one week horizontally |
| Home / End in the activity chart | Jump to the first or last week in the same row |
| Ctrl + Home / End in the activity chart | Jump to the oldest or newest date |
| Esc | Close the active dialog, reaction picker or focused search field |

## Configuration

To change the defaults, copy [server/.env.example](server/.env.example) to `server/.env` or [client/.env.example](client/.env.example) to `client/.env`. Keep any existing settings. Restart the affected service after changing its environment.

Set a private random `JWT_SECRET` on the server before exposing the API. With `NODE_ENV=production`, startup fails if the secret is missing, blank or a known placeholder. Development generates a temporary key in those cases, so signing in again after a restart may be necessary even when MongoDB preserves the account.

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

Deploy the server and client together. Build the client with `npm run build` in `client/`, publish `client/dist/` and start the API with `npm start` in `server/`. Set `CLIENT_URL` to the exact frontend origin, including the scheme and any nonstandard port. Use HTTPS and a proxy that supports WebSocket upgrades.

Use a MongoDB version supported by the installed Mongoose driver with aggregation pipeline updates for reactions. The schema adds indexes for room membership and stable message ordering. Existing accounts and room records need no manual conversion. New registrations reserve the username `system`.

Run a single server process for live presence and removal events. The current Socket.IO adapter, online list and rate limits are local to the process.

## Checks

| Scope | Working directory | Command |
| --- | --- | --- |
| API and socket handlers | `server/` | `npm test` |
| Production build | `client/` | `npm run build` |
| Desktop and mobile browser journeys | `client/` | `npx playwright install chromium` then `npm run test:e2e` |

Install dependencies in both directories with `npm ci` first. [CI](.github/workflows/ci.yml) runs the API tests and production build on pull requests and pushes to `main`. Run the browser checks separately.

The [Playwright configuration](client/playwright.config.js) starts its own temporary API and client. Keep ports 5017 and 5174 free. Your usual development servers can stay running. [Four journeys](client/e2e/critical-flows.spec.js) run in desktop Chromium and an emulated iPhone 13 viewport using Chromium. They cover sending and quoting messages, opening images, restoring sessions, keyboard navigation, drafts, reactions, search and Catch up. Failed runs retain traces, screenshots and video under `client/test-results/`.

## Project layout

| Area | Start here |
| --- | --- |
| Sign-in and navigation | [App](client/src/App.jsx) · [AuthScreen](client/src/components/AuthScreen.jsx) · [RoomHub](client/src/components/RoomHub.jsx) · [Sidebar](client/src/components/Sidebar.jsx) |
| Conversation | [Chat](client/src/components/Chat.jsx) · [Composer](client/src/components/Composer.jsx) · [MessageRow](client/src/components/MessageRow.jsx) |
| Controls | [Command palette](client/src/components/CommandPalette.jsx) · [Members](client/src/components/MembersPanel.jsx) · [Recap](client/src/components/CatchUpPanel.jsx) |
| Client connections | [REST requests](client/src/lib/auth.js) · [Socket connection](client/src/hooks/useSocket.js) |
| HTTP and access | [Entry point](server/index.js) · [Routes](server/app.js) · [Accounts](server/auth.js) · [Rooms](server/rooms.js) |
| Live messages and storage | [Events](server/socket.js) · [Messages](server/messages.js) · [Activity](server/stats.js) · [Database](server/db.js) |

See the [brand guide](BRAND.md) for the design system and the [security audit archive](SECURITY_AUDIT.md) for the historical GitChat review and its original scope.
