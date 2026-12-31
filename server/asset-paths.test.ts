import { describe, expect, it } from "vitest";
import { BRAND_ASSET_PREFIX, BRAND_LOGO_KEY, PRODUCT_ASSET_PREFIX, productImageKey } from "./asset-paths";

describe("asset storage paths", () => {
  it("keeps brand assets in the logos namespace", () => {
    expect(BRAND_ASSET_PREFIX).toBe("logos");
    expect(BRAND_LOGO_KEY).toBe("logos/logo-transparent_ccdffde5.png");
  });

  it("keeps each product image in its product namespace", () => {
    expect(PRODUCT_ASSET_PREFIX).toBe("produtos");
    expect(productImageKey(42, "foto.webp")).toBe("produtos/42/foto.webp");
  });
});
