import { describe, expect, it } from "vitest";
import { isGeneratedSku, nextSku, skuPrefix } from "./product-sku";

describe("product SKU generation", () => {
  it("normalizes the product name into a three-letter prefix", () => {
    expect(skuPrefix("Hidratante Corporal")).toBe("HID");
    expect(skuPrefix("Água Micelar")).toBe("AGU");
  });

  it("increments the next available sequence", () => {
    expect(nextSku("Hidratante Corporal", ["HID-001", "HID-003", "BAT-010"])).toBe("HID-004");
    expect(isGeneratedSku(nextSku("Sérum", []))).toBe(true);
  });
});
