import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
  getDb: vi.fn(),
  getDashboardData: vi.fn(),
  getUserByOpenId: vi.fn(),
  listCatalog: vi.fn(),
  listCategories: vi.fn(),
  listCustomerOrders: vi.fn(),
  listCustomers: vi.fn(),
  listPurchaseOrders: vi.fn(),
  listSales: vi.fn(),
  listSuppliers: vi.fn(),
  upsertUser: vi.fn(),
}));

vi.mock("./db", () => dbMock);

import { inventoryMovements, products, purchaseOrderItems, purchaseOrders, saleItems, sales } from "../drizzle/schema";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

type Change = { table: unknown; values: Record<string, unknown> };

function createContext(role: "admin" | "user" = "admin"): TrpcContext {
  return {
    user: {
      id: 12,
      openId: "operator-test",
      name: "Operadora de teste",
      email: "operadora@biabeauty.com",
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

function buildTransactionDb(options: {
  product?: Record<string, unknown>;
  purchaseItems?: Array<Record<string, unknown>>;
}) {
  const inserts: Change[] = [];
  const updates: Change[] = [];
  const tx = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          if (table === products) return { limit: async () => (options.product ? [options.product] : []) };
          if (table === purchaseOrderItems) return Promise.resolve(options.purchaseItems ?? []);
          return { limit: async () => [] };
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: async (values: Record<string, unknown>) => {
        inserts.push({ table, values });
        return table === sales ? [{ insertId: 77 }] : [{ insertId: 1 }];
      },
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          updates.push({ table, values });
          return [{ affectedRows: 1 }];
        },
      }),
    }),
  };
  return { inserts, updates, db: { transaction: async (callback: (transaction: typeof tx) => unknown) => callback(tx) } };
}

describe("fluxos comerciais persistentes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("registra uma venda, cria os itens e baixa o estoque", async () => {
    const fake = buildTransactionDb({ product: { id: 5, name: "Sérum", active: true, stockQuantity: 3, salePrice: 2500 } });
    dbMock.getDb.mockResolvedValue(fake.db);

    const result = await appRouter.createCaller(createContext("user")).sales.create({
      customerId: null,
      paymentMethod: "pix",
      discount: 200,
      items: [{ productId: 5, quantity: 2 }],
    });

    expect(result.id).toBe(77);
    expect(fake.inserts).toContainEqual(expect.objectContaining({ table: sales, values: expect.objectContaining({ sellerId: 12, subtotal: 5000, total: 4800 }) }));
    expect(fake.inserts).toContainEqual(expect.objectContaining({ table: saleItems, values: expect.arrayContaining([expect.objectContaining({ saleId: 77, productId: 5, quantity: 2, total: 5000 })]) }));
    expect(fake.inserts).toContainEqual(expect.objectContaining({ table: inventoryMovements, values: expect.objectContaining({ productId: 5, type: "saida", quantity: -2, sourceType: "venda" }) }));
    expect(fake.updates).toContainEqual(expect.objectContaining({ table: products }));
  });

  it("registra um ajuste de estoque com responsável e justificativa", async () => {
    const fake = buildTransactionDb({ product: { id: 9, name: "Gloss", stockQuantity: 4 } });
    dbMock.getDb.mockResolvedValue(fake.db);

    await appRouter.createCaller(createContext("admin")).catalog.inventory.adjust({
      productId: 9,
      type: "entrada",
      quantity: 6,
      notes: "Conferência de recebimento",
    });

    expect(fake.updates).toContainEqual(expect.objectContaining({ table: products }));
    expect(fake.inserts).toContainEqual(expect.objectContaining({ table: inventoryMovements, values: expect.objectContaining({ productId: 9, type: "entrada", quantity: 6, sourceType: "ajuste", createdByUserId: 12 }) }));
  });

  it("recebe um pedido de compra e repõe o saldo do produto", async () => {
    const fake = buildTransactionDb({ purchaseItems: [{ id: 32, purchaseOrderId: 23, productId: 9, orderedQuantity: 5, receivedQuantity: 2, unitCost: 1450, total: 7250 }] });
    dbMock.getDb.mockResolvedValue(fake.db);

    await appRouter.createCaller(createContext("admin")).purchaseOrders.receive({ id: 23, items: [{ itemId: 32, quantity: 3 }] });

    expect(fake.updates).toContainEqual(expect.objectContaining({ table: purchaseOrderItems, values: { receivedQuantity: 5 } }));
    expect(fake.updates).toContainEqual(expect.objectContaining({ table: products, values: expect.objectContaining({ costPrice: 1450 }) }));
    expect(fake.inserts).toContainEqual(expect.objectContaining({ table: inventoryMovements, values: expect.objectContaining({ productId: 9, type: "entrada", quantity: 3, sourceType: "pedido_fornecedor", sourceId: 23 }) }));
    expect(fake.updates).toContainEqual(expect.objectContaining({ table: purchaseOrders, values: expect.objectContaining({ status: "recebido" }) }));
  });
});
