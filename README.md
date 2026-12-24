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
The studio manages the image library and website text/contact fields. Screenshot upload, replacement and reset controls are not part of the studio; the public Screenshots gallery embeds the live Altuvera website.

The studio can edit the homepage name, role, eyebrow, biography, CTA labels, location, portrait caption and footer; the full About-page biography and profile facts; public email, WhatsApp number, Instagram and Facebook URLs; the About-page destination link; .

Content changes are saved to PostgreSQL and loaded by the portfolio without a deployment. Search-engine and social-preview metadata have been removed; all routes return a no-index directive.

## Administrator setup

1. Open `/admin`.
2. On first access, enter the one-time setup token and choose one access word. A second, different access word is optional.
3. On later visits, enter either configured access word in the single login field.

Access words are stored as salted scrypt hashes. Login ignores letter case and whitespace, and failed attempts are rate-limited. Sessions are signed, HTTP-only, Secure and expire after 12 hours.

## Environment variables

Server-only sensitive Vercel variables:
- `PORTFOLIO_DATABASE_URL`
- `PORTFOLIO_CMS_SESSION_SECRET`
- `PORTFOLIO_CMS_SETUP_TOKEN`

These belong to the portfolio project and do not connect to Altuvera's production database.

## Mobile interaction

The public interface uses natural vertical scrolling, touch-responsive portrait depth and reduced-motion support. The FI brand mark opens the private studio on a double tap. Visitor location is looked up from Cloudflare request geolocation metadata and the clock uses that visitor's timezone; IP-based city estimates can be affected by VPNs and network routing.

## Live Altuvera device previews

The Screenshots gallery embeds the live Altuvera homepage, destinations, Explore and About pages inside iPhone 18 Pro and MacBook Pro device frames. Saved R2 captures remain behind the real browser viewports as fallbacks. An origin-checked message bridge runs auto-scroll inside each embedded Altuvera document only while its device is visible, then pauses on visitor interaction. This exercises Altuvera's own scroll listeners, route transitions and scroll-to-top control. Framing is limited to the portfolio's production origins. Automatic R2 captures remain available as visual fallbacks; the screenshot upload/reset API has been removed.

## Technology

- Static HTML, CSS and browser JavaScript
- Vercel serverless API routes
- Dedicated Neon PostgreSQL database
- Cloudflare Worker edge routing, Browser Run and R2 screenshots
- `@neondatabase/serverless`

Pushes to `main` trigger production deployments through the connected Vercel project.

---

© Fabrice IGIRANEZA · Kigali, Rwanda




## Quick access to the private studio

- Desktop: press the **period key (.) twice** within a short interval on the public portfolio page. It is ignored while typing in form fields.
- Mobile: tap the **FI** monogram in the top-left corner **twice** in quick succession.
- Direct route: https://portfolio.altuverasafaris.com/admin

The public portfolio remains open to visitors. These shortcuts only open the separate private studio.


### Screenshot retention and visitor locality
- The current live screenshot for each Altuvera page is retained in R2. After a replacement is uploaded and its manifest entry is published, every older timestamped copy for that page is deleted from R2. The old static `workshots/v2` fallbacks are also deleted once all four live images are available; the edge worker rewrites the initial HTML image sources to the active manifest URLs before serving the page.
- Visitor locality is requested from the browser's Geolocation API. When permission is granted, the browser sends its current coordinates directly to BigDataCloud's client-side reverse-geocoding endpoint so the UI can show suburbs/localities as well as cities. When permission is declined or unavailable, the portfolio falls back to an approximate network location. The clock uses the visitor device's local timezone.
