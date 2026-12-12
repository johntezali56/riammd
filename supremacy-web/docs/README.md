# Supremacy Web — project notes

## Runtime layout

- `server.js` — Express API, authentication, game actions, MongoDB integration.
- `public/index.html` — browser app entry point.
- `public/app.js` — browser-side API calls and interaction logic.
- `public/layout.js` — multi-page HUD and navigation shell.
- `public/style.css` — active application stylesheet.
- `package.json` — Node dependencies and start scripts.

Render uses `supremacy-web` as its root directory. Express serves files from `public/`; keep entry-point asset paths stable unless the HTML and server configuration are updated together.

## Design references

The `design/` directory stores source prompts and reference images only. They are not loaded by the running app.

- `design/neo-tokyo-layout-prompt.txt` — requested visual direction and layout requirements.
- `design/reference-images/` — uploaded visual references.

## Deployment

Run `npm install` and `npm start` from this directory. Keep secrets in Render environment variables, never in committed files.
