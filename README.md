# Banda Jairaj — Portfolio & My Cloud

Static personal portfolio website with the **ARCHIE** engineering assistant and the **My Cloud** frontend connecting to a phone-hosted Flask/Waitress backend.

## Architecture Overview

- **Main Portfolio ([`index.html`](index.html))**: Single-page site containing profile, hero, skills, 8 project cards/modals, certifications, resume, **My Cloud** launcher (`#music`), and the **ARCHIE** terminal widget.
- **ARCHIE Assistant ([`api/chat.js`](api/chat.js), [`data/portfolio-knowledge.js`](data/portfolio-knowledge.js))**:
  - Client sends `{ prompt, activeContext, history }` to `POST /api/chat` and falls back to `resolveLocalArchieReply()` in `index.html` when `/api/chat` is unavailable.
  - `api/chat.js` uses `data/portfolio-knowledge.js` as its structured knowledge base (8 resume projects + `My Cloud` on Motorola Moto G 5G) and calls Gemini (`gemini-2.0-flash`) when `GEMINI_API_KEY` is configured, or falls back to `buildFallbackReply()`.
- **My Cloud Frontend ([`cloud/`](cloud/))**:
  - `cloud/index.html`: Password unlock gate (`POST /api/auth/token-login`) and two-card hub.
  - `cloud/music.html`: Folders, All Songs, Audio Upload, YouTube link queueing, Track Select/Rename/Move/Soft-Trash, and Mini Player.
  - `cloud/photos.html`: Chunked Photo/Video upload, `All` / `Photos` / `Videos` filters, Albums, Soft Trash, and Lightbox viewer.
  - Dynamically discovers the active phone tunnel URL from `cloud.json` on the `cloud-state` branch, probes `/healthz`, authenticates via Bearer token, and uses 5-minute signed media tickets for streaming/thumbnails.
- **Static Assets ([`assets/`](assets/))**: Stylesheets (`assets/css/`), certificates (`assets/certs/`), images/favicon (`assets/images/`), and resume PDFs (`assets/resume/`).

## Local Development

Install dependencies once, then run the local Node server (`server.js`):

- **Normal Portfolio & ARCHIE development** (default port `3000`):
  ```bash
  npm install
  npm run dev
  ```
  Opens on `http://localhost:3000`. Serves `index.html`, `404.html`, `assets/`, `data/`, and `cloud/`, and handles `POST /api/chat` locally (loading `GEMINI_API_KEY` from `.env.local` / `.env` if present).

- **Local My Cloud integration with the phone backend** (port `8080`):
  ```bash
  # Bash / macOS / Linux
  PORT=8080 npm run dev
  ```
  ```powershell
  # Windows PowerShell
  $env:PORT="8080"; npm run dev
  ```
  **Why port `8080` is required:** When `CLOUD_DEV_ORIGIN=1` is enabled in the phone's `~/musicapp/.env`, the Flask backend's `DEV_ORIGIN_REGEX` strictly allowlists only `http://localhost:8080` and `http://127.0.0.1:8080` for cross-origin CORS requests (default port `3000` is rejected by CORS).

## Deployment

- **GitHub Pages (Static Frontend)**:
  - Deployed automatically from `master` via [`.github/workflows/static.yml`](.github/workflows/static.yml) to `https://bandajairaj2k5.github.io/portfolio`.
  - Publishes `index.html`, `404.html`, `assets/`, `data/`, and `cloud/`.
- **ARCHIE Serverless Backend (`api/chat.js`)**:
  - GitHub Pages serves static files only and cannot execute Node.js serverless functions (`POST /api/chat` returns `405` on `github.io`).
  - To enable live Gemini-powered responses instead of the static fallback on `index.html`, deploy this repository (or `/api/chat`) to a Node/serverless host such as **Vercel** (`vercel.json`) with `GEMINI_API_KEY` set in its environment variables and route `/api/chat` to it.
