Restored Fabrice IGIRANEZA single-page portfolio based on https://fabrice.edgeone.dev/.

Static site structure:
- index.html: all six page states, loading screen and admin modal
- styles.css: black/white/orange/peach styling, Playfair headings, animated particles, grain and fish cursor
- script.js: page transitions, clock, typewriter taglines, clipboard actions, admin modal and daily Altuvera snapshot display
- cloudflare/portfolio-edge/worker.js: source for the existing Cloudflare R2 snapshot worker

The Contact screenshot reads /api/workshots/manifest and uses the existing Cloudflare daily capture flow. No build step is required.
