import type { Express, Request, Response } from "express";
import { BRAND_LOGO_KEY } from "./asset-paths";
import { storageGetSignedUrl } from "./storage";

export { BRAND_LOGO_KEY };
export const BRAND_LOGO_ROUTE = "/api/brand/logo";

export function registerBrandAssetRoutes(app: Express) {
  app.get(BRAND_LOGO_ROUTE, async (_req: Request, res: Response) => {
    try {
      const signedUrl = await storageGetSignedUrl(BRAND_LOGO_KEY);
      const storageResponse = await fetch(signedUrl);

      if (!storageResponse.ok) {
        console.error(
          `[BrandAsset] storage error: ${storageResponse.status} ${storageResponse.statusText}`,
        );
        res.status(502).send("Brand asset unavailable");
        return;
      }

      const contentType = storageResponse.headers.get("content-type") || "image/png";
      const bytes = Buffer.from(await storageResponse.arrayBuffer());

      res.set({
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
      });
      res.send(bytes);
    } catch (error) {
      console.error("[BrandAsset] failed:", error);
      res.status(502).send("Brand asset unavailable");
    }
  });
}
