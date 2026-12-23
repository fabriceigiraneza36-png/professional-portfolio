# Professional Portfolio — Fabrice IGIRANEZA

Private, responsive personal portfolio with a dedicated database-backed image management studio.

## Public website
- Production: https://fabrice36.vercel.app
- Portfolio Studio: https://fabrice36.vercel.app/admin

## Portfolio Studio
The private studio is part of this portfolio project. It is **not** the Altuvera admin application.

The administrator can replace and reset:
- Homepage hero portrait
- About-page portrait
- Opening loader image / logo
- Browser favicon and mobile home-screen icon

The social-sharing preview automatically follows the homepage portrait. Uploaded image bytes are persisted in the portfolio's dedicated Neon PostgreSQL database. The portfolio API serves each saved image, so changes appear on the public website without a new deployment. Images are optimized in the browser before upload and limited to 3 MB each.

### First administrator setup
1. Open `/admin` on the production portfolio.
2. On the first visit, enter the one-time setup token, your administrator email, and a unique password of at least 12 characters.
3. Use that email and password for later sign-ins.

The first-admin setup is one-time. The database enforces a single portfolio administrator. Sessions are signed, HTTP-only, Secure, and expire after 12 hours.

### Environment variables
The Vercel project uses server-only sensitive variables:
- `PORTFOLIO_DATABASE_URL`
- `PORTFOLIO_CMS_SESSION_SECRET`
- `PORTFOLIO_CMS_SETUP_TOKEN`

They are independent of Altuvera's backend and database.

## Technology
- Static HTML, CSS and browser JavaScript
- Vercel serverless API routes for authentication and image delivery
- Dedicated Neon PostgreSQL database for image bytes and administrator credentials
- `@neondatabase/serverless`

Pushes to `main` trigger production deployments through the connected Vercel project.

---

© Fabrice IGIRANEZA · Kigali, Rwanda
