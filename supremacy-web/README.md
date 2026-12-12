# RIAM Supremacy 888 Web App

The Supremacy browser game runs as a separate Node.js service on Render. It shares the games MongoDB collection with the WhatsApp bot.

## Implemented game systems

- Secure WhatsApp pairing: one-use pairing codes expire after 10 minutes; browser sessions last seven days.
- Country registration through WhatsApp: players choose an available country with .sup choose <country>. A country can only be claimed once in the campaign. The player then uses .sup link to pair their browser.
- Private nation data: each browser is tied to its WhatsApp player. Private resources, garrisons, buildings and queues are only returned to the owning player.
- Owner controls: the configured Game Owner can grant resources, units and building levels, set player levels, and approve player requests.
- Player progression: XP, levels up to 50, daily objectives and objective rewards.
- Timed rewards: one claim per player every 20 minutes, with a level-scaled random reward and a guaranteed special inventory item.
- Nation management: construction, recruitment and resource exchange.
- Multiplayer economy: resource transfers, loan offers, acceptance/decline and loan repayment.
- Diplomacy and war: alliance and peace proposals, war declarations.
- Military movement: browser orders use the same country coordinates and army data as the WhatsApp game. The bot resolves army arrivals and battles.
- Campaign chat, activity feed, online-player presence and MongoDB change-stream updates, with browser polling as a fallback.

## Deploy on Render

The repository root render.yaml defines the riam-supremacy-web service.

| Setting | Value |
|---|---|
| Root Directory | supremacy-web |
| Runtime | Node |
| Build Command | npm install |
| Start Command | npm start |
| Health Check Path | /healthz |

Required Render environment variables:

- MONGODB_URI: Atlas URI for database riam_supremacy.
- SESSION_SECRET: unique random secret of at least 32 characters.
- SUPREMACY_OWNER_PHONE: the Game Owner WhatsApp number in digits only.

Do not put database credentials, session secrets or owner phone numbers in GitHub or frontend code.

## Configure the existing WhatsApp bot host

Set these variables on the bot hosting panel:

- MONGODB_URI: the same Atlas URI used by Render.
- SUPREMACY_WEB_URL: the deployed Render HTTPS URL.
- SUPREMACY_OWNER_PHONE: the Game Owner WhatsApp number in digits only.

Restart the bot after changing environment variables.

### Player registration

1. Player sends .sup choose <country>, for example .sup choose uganda.
2. The bot checks that the country is not already occupied.
3. Player sends .sup link to receive a private browser pairing link.
4. The player opens the link. The browser session remains bound to that WhatsApp account.

The Game Owner account is reserved for Kenya. Its number must match SUPREMACY_OWNER_PHONE on both services. Other players choose any available country.

### Private status commands

- .sup status shows the sender's own national status.
- .sup kenya status is private and works only for the WhatsApp number that owns Kenya.
- .sup italy info remains a public territory information command.

## Shared database and consistency

Both services must use the same Atlas database and database name. The bot watches MongoDB game changes so browser orders can be reflected in WhatsApp settlement timers. Render uses MongoDB change streams to notify connected browsers. If change streams are unavailable, the browser falls back to periodic refresh.

## Testing status

The changed JavaScript files have passed syntax parsing and the browser script's DOM references have been checked. The live Render deployment, two-device multiplayer behaviour, battle settlement and concurrent country selection still require an end-to-end test after the new environment variable is configured.
