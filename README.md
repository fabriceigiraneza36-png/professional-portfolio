# Professional Portfolio — Fabrice IGIRANEZA

Responsive personal portfolio with a private, database-backed Portfolio Studio. Production and preview deployments require Vercel team sign-in.

## Private website and studio

- Preferred production address: https://fabrice-igiraneza.vercel.app
- Alternate production address: https://fabrice36.vercel.app
- Management studio: https://fabrice-igiraneza.vercel.app/admin

Both hostnames are attached to the same Vercel production project. The portfolio's management studio is separate from Altuvera Admin.

## What can be managed

### Image library
- Homepage portrait
- About-page portrait
- Opening loader image / logo
- Browser favicon and mobile home-screen icon

Image bytes are stored in the portfolio's dedicated Neon PostgreSQL database. Images are optimized in the browser before upload and limited to 3 MB each. The social-sharing image follows the homepage portrait.

### Website content
The studio can edit the homepage name, role, eyebrow, biography, CTA labels, location, portrait caption and footer; the full About-page biography and profile facts; public email, WhatsApp number, Instagram and Facebook URLs; the About-page destination link; .

Content changes are saved to PostgreSQL and loaded by the portfolio without a deployment. Search-engine and social-preview metadata have been removed; all routes return a no-index directive.

## Administrator setup

1. Open `/admin`.
2. On first access, enter the one-time setup token, administrator email and a password of at least three characters.
3. Sign in with the administrator email and password on later visits.

The database enforces a single initial administrator. Failed sign-in attempts are rate-limited. Sessions are signed, HTTP-only, Secure and expire after 12 hours.

## Environment variables

Server-only sensitive Vercel variables:
- `PORTFOLIO_DATABASE_URL`
- `PORTFOLIO_CMS_SESSION_SECRET`
- `PORTFOLIO_CMS_SETUP_TOKEN`

These belong to the portfolio project and do not connect to Altuvera's production database.

## Mobile interaction

The public interface supports finger-driven horizontal section swipes with distance and velocity thresholds, touch-responsive portrait depth, and native vertical scrolling. Motion respects the device's reduced-motion preference.

## Technology

- Static HTML, CSS and browser JavaScript
- Vercel serverless API routes
- Dedicated Neon PostgreSQL database
- `@neondatabase/serverless`

Pushes to `main` trigger production deployments through the connected Vercel project.

---

© Fabrice IGIRANEZA · Kigali, Rwanda
