import { describe, expect, it } from "vitest";
import { hasProductDependencies, PRODUCT_DELETE_CONFLICT_MESSAGE } from "./product-management";

describe("product management", () => {
  it("permite excluir somente quando não existem dependências", () => {
    expect(hasProductDependencies([0, 0, 0, 0])).toBe(false);
    expect(hasProductDependencies([0, 1, 0, 0])).toBe(true);
  });

  it("mantém uma orientação clara para preservar o histórico", () => {
    expect(PRODUCT_DELETE_CONFLICT_MESSAGE).toContain("Desative-o em vez de excluir");
  });
});
