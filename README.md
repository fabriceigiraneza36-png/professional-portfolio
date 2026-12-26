Fabrice IGIRANEZA — Original EdgeOne-style portfolio

Reference: https://fabrice.edgeone.dev/

This is a responsive single-page recreation of the black-background reference portfolio. It retains the reference's button-driven Hero, About, Company, Certificates, Location and Contact sections; Playfair Display headings; white/black visual system with orange/peach fish details; grain, particles, live clock, rotating copy and section transitions.

Assets copied from the Altuvera repository:
- assets/fabrice.jpg — Fabrice portrait used in the loader, hero and About frame
- assets/altuvera-logo.svg and assets/altuvera-logo.png — official Altuvera logo files

The Contact page reads the daily screenshot manifest from `/api/workshots/manifest`. The Cloudflare Worker randomly selects one of six Altuvera public pages (home, about, explore, contact, destinations or team), waits for each page's backend-ready marker, chooses a random scroll position, waits for visible images/fonts, uploads and verifies the replacement screenshot in R2, updates the manifest, and then removes previous daily screenshot images.

No build step is required; this is a static site.
