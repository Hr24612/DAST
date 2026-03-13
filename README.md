# DAST Lab App

Intentionally vulnerable full-stack application for testing a DAST scanner in an isolated lab environment.

## What it includes

- Login page with session cookie authentication
- Front-end dashboard with forms and client-side interactions
- Back-end HTTP routes for authenticated data access
- Deliberately insecure patterns for DAST validation, including:
  - Reflected XSS
  - Stored XSS
  - IDOR
  - Open redirect
  - Path traversal
  - Missing CSRF protection
  - Weak session cookie settings
  - Verbose error handling

## Safety

Use this application only in an isolated environment that you control. It is intentionally unsafe and should not be exposed to real users or reused as a production starting point.

## Local run

1. Install Node.js 20 or newer.
2. Run `npm start`
3. Open `http://localhost:3000`

Default credentials:

- Username: `demo`
- Password: `demo123`

## Deploy with a public domain

The simplest path is Render:

1. Push this folder to a GitHub repository.
2. Create a new Web Service in Render and point it at the repo.
3. Render will detect `render.yaml` and build from the included `Dockerfile`.
4. Once deployed, Render assigns a public URL such as `https://dast-lab-app.onrender.com`.
5. Add a custom domain in Render if you want your own hostname.
6. Use that public URL as the target for your DAST scan.

Other easy options:

- Railway: deploy from the same Dockerfile and use the generated `*.up.railway.app` domain.
- Fly.io: deploy the Docker image and use the generated `*.fly.dev` domain.
- An inexpensive VPS: run the Docker container behind Nginx and point any registered domain at the server.

## Authenticated scan notes

- Start your authenticated scan at `/login`
- Log in with the default credentials above
- Everything interesting is behind the session-based login
- The authenticated dashboard is at `/app`

## Main routes

- `/login`
- `/app`
- `/search?q=...`
- `/api/me`
- `/api/orders?id=...`
- `/api/comments`
- `/redirect?next=...`
- `/download?file=...`
- `/debug?message=...`
