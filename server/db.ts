import { and, desc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  auditLogs,
  categories,
  customerOrders,
  customers,
  InsertUser,
  products,
  purchaseOrders,
  saleItems,
  sales,
  suppliers,
  users,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import { hashPassword } from "./local-auth";
import { calculateReceivableTotals } from "./receivables-utils";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;
  textFields.forEach(field => {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  });

  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  values.lastSignedIn = user.lastSignedIn ?? new Date();
  updateSet.lastSignedIn = values.lastSignedIn;

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function getUserByLoginId(loginId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.loginId, loginId)).limit(1);
  return result[0];
}

export async function updateLocalPassword(userId: number, passwordHash: string) {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível");
  await db.update(users).set({ passwordHash, mustChangePassword: false }).where(eq(users.id, userId));
}

export async function revokeLocalSessions(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível");
  await db.update(users).set({ sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, userId));
}

export async function ensureLocalUsers() {
  const db = await getDb();
  if (!db) return;
  const initialPasswordHash = hashPassword("senha123@");
  const initialUsers = [
    { loginId: "adm.master", openId: "local:adm.master", name: "Administrador Master", role: "admin" as const },
    { loginId: "leticia.cugnier", openId: "local:leticia.cugnier", name: "Letícia Cúgnier", role: "user" as const },
    { loginId: "bianca.paiva", openId: "local:bianca.paiva", name: "Bianca Paiva", role: "user" as const },
  ];
  for (const initialUser of initialUsers) {
    const existing = await getUserByLoginId(initialUser.loginId);
    if (existing) continue;
    await db.insert(users).values({ ...initialUser, email: null, loginMethod: "local", passwordHash: initialPasswordHash, mustChangePassword: true });
  }
}

export async function listUsers() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: users.id,
      loginId: users.loginId,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
      mustChangePassword: users.mustChangePassword,
      createdAt: users.createdAt,
      lastSignedIn: users.lastSignedIn,
    })
    .from(users)
    .orderBy(users.name);
}

export async function getDashboardData(userId: number, isAdmin: boolean) {
  const db = await getDb();
  if (!db) return null;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const salesFilter = isAdmin
    ? and(eq(sales.status, "finalizada"), gte(sales.createdAt, startOfDay))
    : and(eq(sales.status, "finalizada"), eq(sales.sellerId, userId), gte(sales.createdAt, startOfDay));
  const orderFilter = isAdmin
    ? sql`${customerOrders.status} NOT IN ('entregue', 'cancelado')`
    : and(eq(customerOrders.sellerId, userId), sql`${customerOrders.status} NOT IN ('entregue', 'cancelado')`);
  const [salesSummary] = await db
    .select({ count: sql<number>`count(*)`, total: sql<number>`coalesce(sum(${sales.total}), 0)` })
    .from(sales)
    .where(salesFilter);
  const [ordersSummary] = await db.select({ count: sql<number>`count(*)` }).from(customerOrders).where(orderFilter);
  const [lowStockSummary] = await db
    .select({ count: sql<number>`count(*)` })
    .from(products)
    .where(sql`${products.active} = true AND ${products.stockQuantity} <= ${products.minStock}`);
  const recentSales = await db
    .select({
      id: sales.id,
      number: sales.number,
      total: sales.total,
      createdAt: sales.createdAt,
      customerName: customers.name,
      sellerName: users.name,
    })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .leftJoin(users, eq(sales.sellerId, users.id))
    .where(isAdmin ? undefined : eq(sales.sellerId, userId))
    .orderBy(desc(sales.createdAt))
    .limit(5);
  const lowStock = await db
    .select({ id: products.id, name: products.name, stockQuantity: products.stockQuantity, minStock: products.minStock })
    .from(products)
    .where(sql`${products.active} = true AND ${products.stockQuantity} <= ${products.minStock}`)
    .orderBy(products.stockQuantity)
    .limit(5);

  const salesBySeller = isAdmin
    ? await db
        .select({ sellerId: sales.sellerId, sellerName: users.name, totalSales: sql<number>`count(${sales.id})`, totalRevenue: sql<number>`coalesce(sum(${sales.total}), 0)` })
        .from(sales)
        .leftJoin(users, eq(sales.sellerId, users.id))
        .where(eq(sales.status, "finalizada"))
        .groupBy(sales.sellerId, users.name)
        .orderBy(sql`coalesce(sum(${sales.total}), 0) desc`)
        .limit(10)
    : [];
  return {
    salesToday: { count: Number(salesSummary?.count ?? 0), total: Number(salesSummary?.total ?? 0) },
    openOrders: Number(ordersSummary?.count ?? 0),
    lowStockCount: Number(lowStockSummary?.count ?? 0),
    recentSales,
    lowStock,
    salesBySeller,
  };
}

export async function listCatalog() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      brand: products.brand,
      imageUrl: products.imageUrl,
      thumbnailUrl: products.thumbnailUrl,
      description: products.description,
      ingredients: products.ingredients,
      salePrice: products.salePrice,
      discountPrice: products.discountPrice,
      costPrice: products.costPrice,
      stockQuantity: products.stockQuantity,
      minStock: products.minStock,
      active: products.active,
      categoryName: categories.name,
      categoryId: products.categoryId,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .orderBy(desc(products.createdAt));
}

export async function listPublicCatalog() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      brand: products.brand,
      imageUrl: products.imageUrl,
      thumbnailUrl: products.thumbnailUrl,
      description: products.description,
      ingredients: products.ingredients,
      salePrice: products.salePrice,
      discountPrice: products.discountPrice,
      stockQuantity: products.stockQuantity,
      minStock: products.minStock,
      active: products.active,
      categoryName: categories.name,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.active, true))
    .orderBy(desc(products.createdAt));
}

export async function listCategories() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(categories).orderBy(categories.name);
}

export async function listCustomers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(customers).orderBy(customers.name);
}

export async function listSuppliers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(suppliers).where(eq(suppliers.active, true)).orderBy(suppliers.businessName);
}

export async function listSales(userId: number, isAdmin: boolean) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: sales.id,
      number: sales.number,
      total: sales.total,
      paymentMethod: sales.paymentMethod,
      createdAt: sales.createdAt,
      customerName: customers.name,
      sellerName: users.name,
    })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .leftJoin(users, eq(sales.sellerId, users.id))
    .where(isAdmin ? undefined : eq(sales.sellerId, userId))
    .orderBy(desc(sales.createdAt))
    .limit(50);
}

export async function getSaleDetails(saleId: number) {
  const db = await getDb();
  if (!db) return null;
  const sale = await db.select().from(sales).where(eq(sales.id, saleId)).limit(1);
  if (!sale[0]) return null;
  const items = await db
    .select({ id: saleItems.id, productId: saleItems.productId, quantity: saleItems.quantity, unitPrice: saleItems.unitPrice, total: saleItems.total, productName: products.name, productSku: products.sku })
    .from(saleItems)
    .leftJoin(products, eq(saleItems.productId, products.id))
    .where(eq(saleItems.saleId, saleId));
  const customer = sale[0].customerId ? await db.select({ id: customers.id, name: customers.name }).from(customers).where(eq(customers.id, sale[0].customerId)).limit(1) : [];
  return { sale: sale[0], items, customer: customer[0] ?? null };
}

export async function listCustomerOrders(userId: number, isAdmin: boolean) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: customerOrders.id,
      number: customerOrders.number,
      status: customerOrders.status,
      total: customerOrders.total,
      dueAt: customerOrders.dueAt,
      createdAt: customerOrders.createdAt,
      customerName: customers.name,
      sellerName: users.name,
      sellerId: customerOrders.sellerId,
    })
    .from(customerOrders)
    .innerJoin(customers, eq(customerOrders.customerId, customers.id))
    .innerJoin(users, eq(customerOrders.sellerId, users.id))
    .where(isAdmin ? undefined : eq(customerOrders.sellerId, userId))
    .orderBy(desc(customerOrders.createdAt))
    .limit(50);
}

export async function listReceivables(userId: number, isAdmin: boolean) {
  const db = await getDb();
  if (!db) return { items: [], totals: { pending: 0, overdue: 0, count: 0 } };
  const orderFilter = isAdmin
    ? sql`${customerOrders.status} NOT IN ('entregue', 'cancelado')`
    : and(eq(customerOrders.sellerId, userId), sql`${customerOrders.status} NOT IN ('entregue', 'cancelado')`);
  const orderRows = await db
    .select({
      id: customerOrders.id,
      number: customerOrders.number,
      type: sql<"Pedido">`'Pedido'`,
      status: customerOrders.status,
      total: customerOrders.total,
      dueAt: customerOrders.dueAt,
      createdAt: customerOrders.createdAt,
      customerName: customers.name,
      sellerName: users.name,
      sellerId: customerOrders.sellerId,
    })
    .from(customerOrders)
    .innerJoin(customers, eq(customerOrders.customerId, customers.id))
    .innerJoin(users, eq(customerOrders.sellerId, users.id))
    .where(orderFilter);
  const salesFilter = isAdmin
    ? and(eq(sales.status, "finalizada"), eq(sales.paymentMethod, "boleto"))
    : and(eq(sales.status, "finalizada"), eq(sales.paymentMethod, "boleto"), eq(sales.sellerId, userId));
  const saleRows = await db
    .select({
      id: sales.id,
      number: sales.number,
      type: sql<"Venda">`'Venda'`,
      status: sql<"Pendente">`'Pendente'`,
      total: sales.total,
      dueAt: sql<Date | null>`NULL`,
      createdAt: sales.createdAt,
      customerName: customers.name,
      sellerName: users.name,
      sellerId: sales.sellerId,
    })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .innerJoin(users, eq(sales.sellerId, users.id))
    .where(salesFilter);
  const items = [...orderRows, ...saleRows].sort((a, b) => {
    const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
    return aDue - bDue || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  return { items, totals: calculateReceivableTotals(items) };
}

export type PurchaseOrderListFilters = { status?: "rascunho" | "enviado" | "parcial" | "recebido" | "cancelado"; supplierId?: number; from?: Date; to?: Date; trashed?: boolean };

export async function listPurchaseOrders(filters: PurchaseOrderListFilters = {}) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [
    filters.trashed ? isNotNull(purchaseOrders.deletedAt) : isNull(purchaseOrders.deletedAt),
    filters.status ? eq(purchaseOrders.status, filters.status) : undefined,
    filters.supplierId ? eq(purchaseOrders.supplierId, filters.supplierId) : undefined,
    filters.from ? gte(purchaseOrders.createdAt, filters.from) : undefined,
    filters.to ? lte(purchaseOrders.createdAt, filters.to) : undefined,
  ].filter(Boolean) as any[];
  return db
    .select({
      id: purchaseOrders.id,
      number: purchaseOrders.number,
      status: purchaseOrders.status,
      total: purchaseOrders.total,
      dueAt: purchaseOrders.dueAt,
      createdAt: purchaseOrders.createdAt,
      deletedAt: purchaseOrders.deletedAt,
      supplierId: purchaseOrders.supplierId,
      supplierName: suppliers.businessName,
    })
    .from(purchaseOrders)
    .innerJoin(suppliers, eq(purchaseOrders.supplierId, suppliers.id))
    .where(and(...conditions))
    .orderBy(desc(purchaseOrders.createdAt))
    .limit(100);
}

export async function listAuditLogs(limit = 100, filters?: { userId?: number; dateFrom?: string; dateTo?: string }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters?.userId) conditions.push(eq(auditLogs.userId, filters.userId));
  if (filters?.dateFrom) conditions.push(gte(auditLogs.createdAt, new Date(filters.dateFrom)));
  if (filters?.dateTo) conditions.push(lte(auditLogs.createdAt, new Date(filters.dateTo + "T23:59:59")));
  const query = db
    .select({
      id: auditLogs.id,
      userId: auditLogs.userId,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      previousValue: auditLogs.previousValue,
      newValue: auditLogs.newValue,
      createdAt: auditLogs.createdAt,
      userName: users.name,
      userLoginId: users.loginId,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.userId, users.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
  return query;
}
