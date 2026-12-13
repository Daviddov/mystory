/**
 * Cloudflare Worker that serves https://my1story.top from the Cloud Run
 * service. Paste it into the Worker in the Cloudflare dashboard and attach the
 * custom domains my1story.top and www.my1story.top (docs/deploy-cloud-run.md,
 * section 7). Not part of the Next.js build.
 *
 * WHY A WORKER. Cloud Run's own domain mapping is not offered in me-west1, and
 * Firebase Hosting forwards only the `__session` cookie, which would break
 * sign-in (Supabase cookies) and learner progress (mystory_learner). The
 * Worker forwards every request with its cookies and body unchanged.
 *
 * - www is redirected to the bare domain (301).
 * - x-forwarded-host tells Next.js the public host, so Server Actions accept
 *   the browser's Origin and absolute URLs are built for the domain.
 * - A redirect that still names the run.app address is rewritten to the
 *   domain, so a visitor never lands on the run.app URL.
 */
const ORIGIN = "https://mystory-157740639778.me-west1.run.app";
const DOMAIN = "my1story.top";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname === `www.${DOMAIN}`) {
      url.hostname = DOMAIN;
      return Response.redirect(url.toString(), 301);
    }

    const headers = new Headers(request.headers);
    headers.set("x-forwarded-host", DOMAIN);
    headers.set("x-forwarded-proto", "https");

    const response = await fetch(ORIGIN + url.pathname + url.search, {
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual",
    });

    const location = response.headers.get("location");
    if (!location || !location.startsWith(ORIGIN)) return response;
    const fixed = new Response(response.body, response);
    fixed.headers.set("location", `https://${DOMAIN}${location.slice(ORIGIN.length)}`);
    return fixed;
  },
};
