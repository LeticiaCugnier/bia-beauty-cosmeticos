import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { assertAvailableStock, calculateTotal, getInventoryDelta } from "./commerce-utils";
import type { TrpcContext } from "./_core/context";

function contextWithRole(role: "admin" | "user"): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "test-user",
      name: "Teste",
      email: "teste@biabeauty.com",
      loginMethod: "manus",
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => undefined } as TrpcContext["res"],
  };
}

describe("regras comerciais", () => {
  it("calcula o total da venda em centavos e aplica desconto", () => {
    expect(calculateTotal([{ quantity: 2, unitPrice: 1590 }, { quantity: 1, unitPrice: 2350 }], 340)).toEqual({ subtotal: 5530, total: 5190 });
  });

  it("recusa descontos superiores ao subtotal", () => {
    expect(() => calculateTotal([{ quantity: 1, unitPrice: 1000 }], 1001)).toThrow("Desconto inválido");
  });

  it("recusa uma venda com estoque insuficiente", () => {
    expect(() => assertAvailableStock(2, 3, "Sérum Facial")).toThrow("Estoque insuficiente para Sérum Facial");
  });

  it("aplica sinal correto a entradas, saídas e ajustes de estoque", () => {
    expect(getInventoryDelta("entrada", 8)).toBe(8);
    expect(getInventoryDelta("saida", 3)).toBe(-3);
    expect(getInventoryDelta("ajuste", -2)).toBe(-2);
  });
});

describe("permissões", () => {
  it("impede que o perfil Vendedor cadastre produtos", async () => {
    const caller = appRouter.createCaller(contextWithRole("user"));
    await expect(caller.catalog.products.create({
      sku: "BB-001",
      name: "Produto de teste",
      brand: null,
      description: null,
      categoryId: null,
      salePrice: 1000,
      costPrice: 500,
      minStock: 1,
      initialStock: 1,
      active: true,
    })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("impede que o perfil Vendedor consulte fornecedores", async () => {
    const caller = appRouter.createCaller(contextWithRole("user"));
    await expect(caller.catalog.suppliers.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
