# Zstudio — CRT convex screen

A Zstudio landing page built inside the extracted convex-screen shape from galekto.com,
inspired by thomasgertenbach.com.

**Live:** https://zstudio-crt.onrender.com

Deployed on Render as a static site. Pushing to `main` triggers a deploy.

## Stack

Plain HTML, CSS and Canvas 2D. No build step, no dependencies, no framework.

- `index.html` — page structure, CRT layers, Zstudio content
- `crt-screen.css` / `crt-screen.js` — the barrel clip-path glass and its shading
- `glow.js` — the tube's four-hue rim: a WebGL overlay clipped by the barrel
- `landing.css` / `landing.js` — layout, hero, card field, drag/click, wind, dust, audio
- `marvin.css` / `marvin.js`, `marvin-panel.css` / `marvin-panel.js` — the assistant
- `lead-server/` — the brief's lead endpoint and dashboard (node, no dependencies)

## Local

```sh
cd crt-screen && python3 -m http.server 12000
```

## Deploy to Render

Two services, both free, both from this repo:

| Service | Type | URL | Root | Publish / start |
| --- | --- | --- | --- | --- |
| `zstudio-crt` | static site | https://zstudio-crt.onrender.com | `/` | publish `./crt-screen`, no build |
| `minsky-leads` | web service (node) | https://minsky-leads.onrender.com | `lead-server` | build `npm install`, start `npm start` |

`render.yaml` describes both. Push to `main`, then either **New → Blueprint** or
create the two services by hand with the settings above.

The site posts the brief to the lead service cross-origin. Set `CORS_ORIGIN` on the
web service to the site origin (`https://zstudio-crt.onrender.com`); a comma-separated
list allows a preview host too. Locally the site posts to `/api/lead` on its own origin,
so `node lead-server/lead-server.mjs` plus a static server is enough.

A free web service sleeps when idle, and the first request then takes half a minute.
The panel pings `/healthz` when the brief starts so the submit lands on a warm
instance, and gives up after 25 seconds with the email draft instead of hanging.

Leads live in `lead-server/leads.jsonl`, which on Render is **ephemeral**: a redeploy
or a restart starts empty. Set `SLACK_WEBHOOK_URL` to keep a copy, and read
`/leads` (add `LEADS_KEY` and `?key=` to lock it) for the scored dashboard.
