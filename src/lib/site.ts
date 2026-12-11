/**
 * Canonical site origin used for metadataBase, sitemap.xml, robots.txt, and JSON-LD.
 * Automatically picks up NEXT_PUBLIC_SITE_URL or Vercel's production URL once deployed.
 */
export function getSiteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return "https://offmeta-lol.vercel.app";
}
