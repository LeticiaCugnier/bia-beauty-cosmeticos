export const BRAND_ASSET_PREFIX = "logos";
export const PRODUCT_ASSET_PREFIX = "produtos";
export const BRAND_LOGO_FILE = "logo-transparent_ccdffde5.png";

export const BRAND_LOGO_KEY = `${BRAND_ASSET_PREFIX}/${BRAND_LOGO_FILE}`;

export function productImageKey(productId: number, fileName: string) {
  return `${PRODUCT_ASSET_PREFIX}/${productId}/${fileName}`;
}
