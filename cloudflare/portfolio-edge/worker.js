"use strict";

const ORIGIN = "https://fabrice36.vercel.app";

export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    const target = new URL(incoming.pathname + incoming.search, ORIGIN);
    const headers = new Headers(request.headers);

    // The upstream Host is derived from ORIGIN. Forward the visitor origin
    // for diagnostics, but use the upstream origin for the CMS same-origin guard.
    headers.delete("host");
    headers.set("x-forwarded-host", incoming.host);
    headers.set("x-forwarded-proto", incoming.protocol.slice(0, -1));

    const clientIp = request.headers.get("cf-connecting-ip");
    if (clientIp) {
      headers.set("x-forwarded-for", clientIp);
      headers.set("x-real-ip", clientIp);
    }

    if (headers.has("origin")) headers.set("origin", ORIGIN);
    const referer = headers.get("referer");
    if (referer) {
      try {
        const parsed = new URL(referer);
        if (parsed.host === incoming.host) {
          headers.set("referer", ORIGIN + parsed.pathname + parsed.search + parsed.hash);
        }
      } catch {
        headers.delete("referer");
      }
    }

    const init = {
      method: request.method,
      headers,
      redirect: "manual"
    };
    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }

    try {
      const upstream = await fetch(new Request(target.toString(), init));
      const responseHeaders = new Headers(upstream.headers);
      responseHeaders.set("x-portfolio-edge", "cloudflare");
      responseHeaders.set(
        "x-robots-tag",
        "noindex, nofollow, noarchive, nosnippet, noimageindex"
      );
      responseHeaders.delete("content-length");
      responseHeaders.delete("content-encoding");

      const location = responseHeaders.get("location");
      if (location) {
        try {
          const destination = new URL(location, ORIGIN);
          if (destination.hostname === "vercel.app" ||
              destination.hostname.endsWith(".vercel.app")) {
            responseHeaders.set(
              "location",
              incoming.origin + destination.pathname + destination.search + destination.hash
            );
          }
        } catch {
          // Preserve non-URL Location values unchanged.
        }
      }

      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders
      });
    } catch (error) {
      console.error("Portfolio origin request failed:", error);
      return new Response("The portfolio is temporarily unavailable. Please try again shortly.", {
        status: 502,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store",
          "x-portfolio-edge": "cloudflare",
          "x-robots-tag": "noindex, nofollow, noarchive"
        }
      });
    }
  }
};
