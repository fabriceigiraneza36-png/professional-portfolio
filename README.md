# Professional Portfolio — Fabrice IGIRANEZA

Responsive personal portfolio with a private, database-backed Portfolio Studio. The public website is open to visitors; Vercel deployment sign-in protection is disabled.

## Private website and studio

- Preferred public address: https://portfolio.altuverasafaris.com
- Direct Vercel fallback: https://fabrice-igiraneza.vercel.app
- Alternate Vercel fallback: https://fabrice36.vercel.app
- Management studio: https://portfolio.altuverasafaris.com/admin

The public hostname is served through a Cloudflare Worker edge proxy, which forwards requests to the Vercel production alias. This provides an alternate visitor-to-edge network path while retaining Vercel as the application origin. The Worker source is tracked at `cloudflare/portfolio-edge/worker.js`. The portfolio's management studio is separate from Altuvera Admin.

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




## Quick access to the private studio

- Desktop: press the **period key (.)** on the public portfolio page. It does not use a modifier combination and is ignored while typing in form fields.
- Mobile: tap the **FI** monogram in the top-left corner **three times** in quick succession.
- Direct route: https://portfolio.altuverasafaris.com/admin

The public portfolio remains open to visitors. These shortcuts only open the separate private studio.
