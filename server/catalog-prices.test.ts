import { describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import { validatePrices } from "./routers/catalog";

describe("catalog.validatePrices", () => {
  it("accepts a valid promotional price below the sale price", () => {
    expect(() => validatePrices(10000, 7990)).not.toThrow();
  });

  it("accepts products without a promotional price", () => {
    expect(() => validatePrices(10000, null)).not.toThrow();
    expect(() => validatePrices(10000)).not.toThrow();
  });

  it("rejects a promotion equal to or above the sale price", () => {
    expect(() => validatePrices(10000, 10000)).toThrowError(TRPCError);
    expect(() => validatePrices(10000, 12000)).toThrow("O preço promocional deve ser menor que o preço de venda.");
  });
});
