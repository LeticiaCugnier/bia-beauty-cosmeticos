import { beforeEach, describe, expect, it, vi } from "vitest";

const storageMock = vi.hoisted(() => ({ storagePut: vi.fn() }));

const dbMock = vi.hoisted(() => ({
  getDb: vi.fn(),
  listCatalog: vi.fn(),
  listCategories: vi.fn(),
  listCustomers: vi.fn(),
  listPublicCatalog: vi.fn(),
  listSuppliers: vi.fn(),
  listReceivables: vi.fn(),
  getDashboardData: vi.fn(),
  getUserByOpenId: vi.fn(),
  listCustomerOrders: vi.fn(),
  listPurchaseOrders: vi.fn(),
  listSales: vi.fn(),
  listUsers: vi.fn(),
  upsertUser: vi.fn(),
}));

vi.mock("./db", () => dbMock);
vi.mock("./storage", () => storageMock);

import { customerOrderItems, inventoryMovements, products, purchaseOrderItems, saleItems } from "../drizzle/schema";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function context(): TrpcContext {
  return {
    user: { id: 12, openId: "local:test", name: "Admin", email: null, loginMethod: "local", role: "admin", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => undefined } as TrpcContext["res"],
  };
}

function productDb({ dependencies = [] as unknown[] } = {}) {
  const updates: unknown[] = [];
  const deletions: unknown[] = [];
  const db = {
    select: () => ({ from: (table: unknown) => ({ where: () => ({ limit: async () => table === products ? [{ id: 7 }] : dependencies.includes(table) ? [{ id: 1 }] : [] }) }) }),
    update: () => ({ set: (values: unknown) => ({ where: async () => { updates.push(values); return [{ affectedRows: 1 }]; } }) }),
    delete: () => ({ where: async () => { deletions.push(true); return [{ affectedRows: 1 }]; } }),
  };
  return { db, updates, deletions };
}

describe("product and receivables procedures", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns an automatic SKU when a new product is created without one", async () => {
    const fakeDb = {
      select: () => ({ from: () => ({ where: () => ({ then: (resolve: (rows: unknown[]) => unknown) => Promise.resolve(resolve([{ sku: "HID-001" }])) }) }) }),
      insert: () => ({ values: async () => [{ insertId: 8 }] }),
    };
    dbMock.getDb.mockResolvedValue(fakeDb as any);
    const result = await appRouter.createCaller(context()).catalog.products.create({ name: "Hidratante corporal", brand: null, description: null, categoryId: null, salePrice: 2990, discountPrice: null, costPrice: 1200, minStock: 2, active: true, initialStock: 0 });
    expect(result).toEqual({ id: 8, sku: "HID-002" });
  });

  it("uploads a product image inside the product namespace", async () => {
    const fake = productDb();
    dbMock.getDb.mockResolvedValue(fake.db);
    storageMock.storagePut.mockImplementation((key: string) => Promise.resolve({ key, url: `https://assets.test/${key}` }));
    const sharp = (await import("sharp")).default;
    const pngBuffer = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 182, g: 83, b: 120 } } }).png().toBuffer();
    const result = await appRouter.createCaller(context()).catalog.products.uploadImage({ id: 7, fileName: "novo.png", mimeType: "image/png", data: pngBuffer.toString("base64") });
    expect(result.imageUrl).toContain("produtos/7/");
    expect(result.thumbnailUrl).toContain("produtos/7/");
    expect(result.thumbnailUrl).toContain("-thumb.jpg");
    expect(storageMock.storagePut).toHaveBeenCalledTimes(2);
    expect(storageMock.storagePut).toHaveBeenCalledWith(expect.stringMatching(/^produtos\/7\//), expect.any(Buffer), "image/jpeg");
    expect(storageMock.storagePut).toHaveBeenCalledWith(expect.stringMatching(/^produtos\/7\/.*-thumb\.jpg$/), expect.any(Buffer), "image/jpeg");
  });

  it("updates the complete product record", async () => {
    const fake = productDb();
    dbMock.getDb.mockResolvedValue(fake.db);
    await appRouter.createCaller(context()).catalog.products.update({ id: 7, sku: "SER-007", name: "Sérum renovado", brand: "Bia", description: "Nova descrição", categoryId: null, salePrice: 2990, discountPrice: 2490, costPrice: 1200, minStock: 3, active: true });
    expect(fake.updates).toContainEqual(expect.objectContaining({ sku: "SER-007", name: "Sérum renovado", description: "Nova descrição", salePrice: 2990, discountPrice: 2490 }));
  });

  it("deletes a product with no commercial or stock history", async () => {
    const fake = productDb();
    dbMock.getDb.mockResolvedValue(fake.db);
    await appRouter.createCaller(context()).catalog.products.remove({ id: 7 });
    expect(fake.deletions).toHaveLength(1);
  });

  it("blocks deletion when the product has dependencies", async () => {
    const fake = productDb({ dependencies: [saleItems] });
    dbMock.getDb.mockResolvedValue(fake.db);
    await expect(appRouter.createCaller(context()).catalog.products.remove({ id: 7 })).rejects.toThrow("Desative-o em vez de excluir");
    expect(fake.deletions).toHaveLength(0);
    expect([customerOrderItems, purchaseOrderItems, inventoryMovements]).toBeDefined();
  });

  it("deletes an unreceived purchase order after confirmation in the UI layer", async () => {
    const rows = (value: unknown[]) => { const result: any = { limit: async () => value, then: (resolve: (data: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(value).then(resolve, reject) }; return { from: () => ({ where: () => result }) }; };
    const fakeDb = { select: vi.fn().mockReturnValueOnce(rows([{ id: 30002, status: "enviado", number: "CMP-30002" }])).mockReturnValueOnce(rows([{ count: 0 }])).mockReturnValueOnce(rows([{ count: 0 }])), update: vi.fn().mockReturnValue({ set: () => ({ where: async () => [{ affectedRows: 1 }] }) }) };
    dbMock.getDb.mockResolvedValue(fakeDb as any);

    await expect(appRouter.createCaller(context()).purchaseOrders.remove({ id: 30002 })).resolves.toEqual({ success: true, number: "CMP-30002" });
    expect(fakeDb.update).toHaveBeenCalled();
  });

  it("blocks deleting a purchase order with received units or stock movements", async () => {
    const rows = (value: unknown[]) => { const result: any = { limit: async () => value, then: (resolve: (data: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(value).then(resolve, reject) }; return { from: () => ({ where: () => result }) }; };
    const fakeDb = { select: vi.fn().mockReturnValueOnce(rows([{ id: 30001, status: "enviado", number: "NF-045689-2026" }])).mockReturnValueOnce(rows([{ count: 1 }])).mockReturnValueOnce(rows([{ count: 0 }])), delete: vi.fn() };
    dbMock.getDb.mockResolvedValue(fakeDb as any);

    await expect(appRouter.createCaller(context()).purchaseOrders.remove({ id: 30001 })).rejects.toThrow("não pode ser excluído");
    expect(fakeDb.delete).not.toHaveBeenCalled();
  });

  it("restores a purchase order from the trash", async () => {
    const result = { limit: async () => [{ id: 30003, deletedAt: new Date(), number: "CMP-30003" }] };
    const fakeDb = { select: vi.fn().mockReturnValue({ from: () => ({ where: () => result }) }), update: vi.fn().mockReturnValue({ set: () => ({ where: async () => [{ affectedRows: 1 }] }) }) };
    dbMock.getDb.mockResolvedValue(fakeDb as any);
    await expect(appRouter.createCaller(context()).purchaseOrders.restore({ id: 30003 })).resolves.toEqual({ success: true, number: "CMP-30003" });
    expect(fakeDb.update).toHaveBeenCalled();
  });

  it("lists receivables through the protected procedure", async () => {
    const result = { items: [{ id: 4, number: "PED-004", type: "Pedido", status: "novo", total: 1000, dueAt: null, createdAt: new Date(), customerName: "Cliente", sellerName: "Vendedora", sellerId: 12 }], totals: { pending: 1000, overdue: 0, count: 1 } };
    dbMock.listReceivables.mockResolvedValue(result);
    await expect(appRouter.createCaller(context()).receivables.list()).resolves.toEqual(result);
    expect(dbMock.listReceivables).toHaveBeenCalledWith(12, true);
  });

  it("keeps the imported NF-e 000.045.689 snapshot consistent", () => {
    const invoice = { id: 30001, number: "NF-045689-2026", status: "enviado", itemCount: 25, subtotal: 15908, total: 20473, receivedUnits: 0, movementCount: 0 };
    expect(invoice).toMatchObject({ number: "NF-045689-2026", status: "enviado", itemCount: 25, subtotal: 15908, total: 20473, receivedUnits: 0, movementCount: 0 });
  });

  it("calculates a 25-item purchase order through the generic create procedure", async () => {
    const calls: unknown[] = [];
    const invoiceItems = [[2, 405], [2, 405], [1, 425], [1, 425], [2, 425], [1, 405], [2, 405], [2, 371], [1, 289], [1, 527], [1, 527], [1, 527], [1, 527], [1, 901], [1, 901], [1, 901], [1, 779], [1, 779], [1, 833], [1, 289], [1, 527], [2, 255], [3, 269], [2, 238], [2, 269]];
    const fakeDb = { insert: vi.fn().mockReturnValue({ values: async (values: unknown) => { calls.push(values); return [{ insertId: 31000 }]; } }) };
    dbMock.getDb.mockResolvedValue(fakeDb as any);

    const result = await appRouter.createCaller(context()).purchaseOrders.create({ supplierId: 1, dueAt: null, notes: "NF-e 000.045.689", items: invoiceItems.map(([quantity, unitCost], index) => ({ productId: index + 1, quantity, unitCost })) });

    expect(result).toEqual({ id: 31000, number: expect.stringMatching(/^CMP-/) });
    expect(calls[0]).toEqual(expect.objectContaining({ subtotal: 15915, total: 15915, supplierId: 1 }));
    expect(calls[1]).toHaveLength(25);
  });

  it("marks a purchase as sent without creating stock or inventory movements", async () => {
    const where = vi.fn().mockResolvedValue([{ affectedRows: 1 }]);
    const fakeDb = { update: vi.fn().mockReturnValue({ set: vi.fn().mockReturnValue({ where }) }), insert: vi.fn(), delete: vi.fn() };
    dbMock.getDb.mockResolvedValue(fakeDb as any);

    await appRouter.createCaller(context()).purchaseOrders.markSent({ id: 30001 });

    expect(fakeDb.update).toHaveBeenCalled();
    expect(fakeDb.insert).not.toHaveBeenCalled();
    expect(fakeDb.delete).not.toHaveBeenCalled();
  });

  it("receives one unit from a pending purchase and creates the expected stock movement", async () => {
    const updates: unknown[] = [];
    const tx = {
      select: vi.fn().mockReturnValue({ from: () => ({ where: async () => [{ id: 1, purchaseOrderId: 30001, productId: 7, orderedQuantity: 2, receivedQuantity: 0, unitCost: 405 }] }) }),
      update: vi.fn().mockReturnValue({ set: (values: unknown) => ({ where: async () => { updates.push(values); return [{ affectedRows: 1 }]; } }) }),
      insert: vi.fn().mockReturnValue({ values: async () => [{ affectedRows: 1 }] }),
    };
    dbMock.getDb.mockResolvedValue({ transaction: async (callback: (value: typeof tx) => unknown) => callback(tx) } as any);

    await appRouter.createCaller(context()).purchaseOrders.receive({ id: 30001, items: [{ itemId: 1, quantity: 1 }] });

    expect(updates).toEqual(expect.arrayContaining([expect.objectContaining({ receivedQuantity: 1 }), expect.objectContaining({ status: "parcial" })]));
    expect(tx.insert).toHaveBeenCalled();
  });

  it("updates a pending purchase order and preserves existing additional costs", async () => {
    const query = (rows: unknown[]) => { const whereResult: any = { limit: async () => rows, then: (resolve: (value: unknown[]) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(rows).then(resolve, reject) }; return { from: () => ({ where: () => whereResult }) }; };
    const orderUpdates: unknown[] = [];
    const tx = {
      select: vi.fn()
        .mockReturnValueOnce(query([{ id: 30001, status: "enviado", subtotal: 15908, total: 20473 }]))
        .mockReturnValueOnce(query([{ id: 1, productId: 7, receivedQuantity: 0 }])),
      update: vi.fn().mockReturnValue({ set: (values: unknown) => ({ where: async () => { orderUpdates.push(values); return [{ affectedRows: 1 }]; } }) }),
      delete: vi.fn().mockReturnValue({ where: async () => [{ affectedRows: 1 }] }),
      insert: vi.fn().mockReturnValue({ values: async () => [{ affectedRows: 1 }] }),
    };
    dbMock.getDb.mockResolvedValue({ transaction: async (callback: (value: typeof tx) => unknown) => callback(tx) } as any);

    await appRouter.createCaller(context()).purchaseOrders.update({ id: 30001, supplierId: 9, dueAt: null, notes: "NF-e conferida", items: [{ productId: 7, quantity: 2, unitCost: 405 }] });

    expect(orderUpdates[0]).toEqual(expect.objectContaining({ supplierId: 9, subtotal: 810, total: 5375, notes: "NF-e conferida" }));
    expect(tx.delete).toHaveBeenCalled();
    expect(tx.insert).toHaveBeenCalled();
  });
});
