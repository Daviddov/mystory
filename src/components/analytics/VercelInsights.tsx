import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

/**
 * Vercel Web Analytics and Speed Insights, only when the site runs on Vercel
 * (Vercel sets VERCEL=1 for the build and at runtime). Anywhere else, such as
 * the Cloud Run image (docs/deploy-cloud-run.md), their scripts would request
 * /_vercel/insights/* and get a 404 on every page.
 */
export function VercelInsights() {
  if (!process.env.VERCEL) return null;
  return (
    <>
      <Analytics />
      <SpeedInsights />
    </>
  );
}
