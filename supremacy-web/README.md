# RIAM Supremacy 888 Web App

This is a separate Node.js web service for the Supremacy game in RIAM-MD. It is designed to run on Render independently from the WhatsApp bot.

## Current implementation

- Express web service with a health endpoint at `/healthz`.
- MongoDB-backed game-room reader using the same `games` collection and document shape as the bot plugin.
- Single-use, 10-minute WhatsApp pairing codes and seven-day browser sessions.
- Private browser session cookie (HttpOnly, Secure, SameSite=Lax).
- Responsive campaign dashboard with country ownership, player resources, stationed troops, moving armies, and diplomacy overview.
- Dashboard refreshes when the browser reloads. Live push updates and browser game-action controls are the next implementation stage.

## Deploy on Render

Create a **New → Web Service** and connect `johntezali56/riammd`.

| Setting | Value |
|---|---|
| Name | `riam-supremacy-web` |
| Branch | `main` |
| Root Directory | `supremacy-web` |
| Runtime | `Node` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Health Check Path | `/healthz` |

Add these environment variables in Render:

- `MONGODB_URI`: the Atlas URI, including the database name `riam_supremacy`.
- `SESSION_SECRET`: a unique random secret of at least 32 characters. Generate one with `openssl rand -hex 32`.

Do not put credentials in GitHub or in frontend JavaScript.

## Configure the WhatsApp bot host

Set the same `MONGODB_URI` on the existing RIAM-MD bot server. Also set:

- `SUPREMACY_WEB_URL`: the deployed Render HTTPS URL, for example `https://riam-supremacy-web.onrender.com`.

Restart the bot after setting the variables. In a game group, `.sup link` creates a private one-use browser link for the requesting WhatsApp player. The link expires after 10 minutes and must not be forwarded.

Both services must use the same Atlas database and database name. The bot is not hosted on Render.

## MongoDB Atlas

The Atlas database user needs read/write access to the `riam_supremacy` database. Atlas Network Access must allow connections from both Render and the bot host. Prefer restricting access to known outbound IP addresses when those are available.

## Important

The web app is not yet a complete interactive game client. The shared MongoDB connection and secure pairing foundation are in place; browser actions, live push updates, and full preference persistence still need to be implemented and tested before the app is ready for players.
