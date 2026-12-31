import {
  boolean,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  loginId: varchar("loginId", { length: 120 }).unique(),
  passwordHash: varchar("passwordHash", { length: 255 }),
  mustChangePassword: boolean("mustChangePassword").notNull().default(false),
  active: boolean("active").notNull().default(true),
  sessionVersion: int("sessionVersion").notNull().default(0),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const categories = mysqlTable(
  "categories",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [uniqueIndex("categories_name_unique").on(table.name)],
);

export const products = mysqlTable(
  "products",
  {
    id: int("id").autoincrement().primaryKey(),
    sku: varchar("sku", { length: 64 }).notNull(),
    name: varchar("name", { length: 180 }).notNull(),
    brand: varchar("brand", { length: 120 }),
    imageUrl: text("imageUrl"),
    thumbnailUrl: text("thumbnailUrl"),
    description: text("description"),
    categoryId: int("categoryId").references(() => categories.id, { onDelete: "set null" }),
    salePrice: int("salePrice").notNull(),
    discountPrice: int("discountPrice"),
    costPrice: int("costPrice").notNull().default(0),
    stockQuantity: int("stockQuantity").notNull().default(0),
    minStock: int("minStock").notNull().default(0),
    ingredients: text("ingredients"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("products_sku_unique").on(table.sku),
    index("products_category_idx").on(table.categoryId),
    index("products_active_idx").on(table.active),
  ],
);

export const customers = mysqlTable(
  "customers",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 180 }).notNull(),
    phone: varchar("phone", { length: 32 }),
    email: varchar("email", { length: 320 }),
    notes: text("notes"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("customers_name_idx").on(table.name)],
);

export const suppliers = mysqlTable(
  "suppliers",
  {
    id: int("id").autoincrement().primaryKey(),
    businessName: varchar("businessName", { length: 180 }).notNull(),
    contactName: varchar("contactName", { length: 180 }),
    phone: varchar("phone", { length: 32 }),
    email: varchar("email", { length: 320 }),
    taxId: varchar("taxId", { length: 32 }),
    notes: text("notes"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("suppliers_name_idx").on(table.businessName)],
);

export const sales = mysqlTable(
  "sales",
  {
    id: int("id").autoincrement().primaryKey(),
    number: varchar("number", { length: 32 }).notNull(),
    customerId: int("customerId").references(() => customers.id, { onDelete: "set null" }),
    sellerId: int("sellerId").notNull().references(() => users.id),
    paymentMethod: mysqlEnum("paymentMethod", [
      "pix",
      "dinheiro",
      "cartao_credito",
      "cartao_debito",
      "boleto",
      "transferencia",
      "outro",
    ]).notNull(),
    status: mysqlEnum("status", ["finalizada", "cancelada"]).notNull().default("finalizada"),
    subtotal: int("subtotal").notNull(),
    discount: int("discount").notNull().default(0),
    total: int("total").notNull(),
    notes: text("notes"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    uniqueIndex("sales_number_unique").on(table.number),
    index("sales_seller_idx").on(table.sellerId),
    index("sales_created_idx").on(table.createdAt),
  ],
);

export const saleItems = mysqlTable(
  "saleItems",
  {
    id: int("id").autoincrement().primaryKey(),
    saleId: int("saleId").notNull().references(() => sales.id, { onDelete: "cascade" }),
    productId: int("productId").notNull().references(() => products.id),
    quantity: int("quantity").notNull(),
    unitPrice: int("unitPrice").notNull(),
    total: int("total").notNull(),
  },
  table => [index("sale_items_sale_idx").on(table.saleId), index("sale_items_product_idx").on(table.productId)],
);

export const customerOrders = mysqlTable(
  "customerOrders",
  {
    id: int("id").autoincrement().primaryKey(),
    number: varchar("number", { length: 32 }).notNull(),
    customerId: int("customerId").notNull().references(() => customers.id),
    sellerId: int("sellerId").notNull().references(() => users.id),
    status: mysqlEnum("status", ["novo", "confirmado", "separando", "pronto", "entregue", "cancelado"])
      .notNull()
      .default("novo"),
    subtotal: int("subtotal").notNull(),
    discount: int("discount").notNull().default(0),
    total: int("total").notNull(),
    dueAt: timestamp("dueAt"),
    notes: text("notes"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("customer_orders_number_unique").on(table.number),
    index("customer_orders_seller_idx").on(table.sellerId),
    index("customer_orders_status_idx").on(table.status),
  ],
);

export const customerOrderItems = mysqlTable(
  "customerOrderItems",
  {
    id: int("id").autoincrement().primaryKey(),
    customerOrderId: int("customerOrderId").notNull().references(() => customerOrders.id, { onDelete: "cascade" }),
    productId: int("productId").notNull().references(() => products.id),
    quantity: int("quantity").notNull(),
    unitPrice: int("unitPrice").notNull(),
    total: int("total").notNull(),
  },
  table => [index("customer_order_items_order_idx").on(table.customerOrderId)],
);

export const purchaseOrders = mysqlTable(
  "purchaseOrders",
  {
    id: int("id").autoincrement().primaryKey(),
    number: varchar("number", { length: 32 }).notNull(),
    supplierId: int("supplierId").notNull().references(() => suppliers.id),
    createdByUserId: int("createdByUserId").notNull().references(() => users.id),
    status: mysqlEnum("status", ["rascunho", "enviado", "parcial", "recebido", "cancelado"])
      .notNull()
      .default("rascunho"),
    subtotal: int("subtotal").notNull(),
    total: int("total").notNull(),
    dueAt: timestamp("dueAt"),
    receivedAt: timestamp("receivedAt"),
    notes: text("notes"),
    deletedAt: timestamp("deletedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("purchase_orders_number_unique").on(table.number),
    index("purchase_orders_supplier_idx").on(table.supplierId),
    index("purchase_orders_status_idx").on(table.status),
  ],
);

export const purchaseOrderItems = mysqlTable(
  "purchaseOrderItems",
  {
    id: int("id").autoincrement().primaryKey(),
    purchaseOrderId: int("purchaseOrderId").notNull().references(() => purchaseOrders.id, { onDelete: "cascade" }),
    productId: int("productId").notNull().references(() => products.id),
    orderedQuantity: int("orderedQuantity").notNull(),
    receivedQuantity: int("receivedQuantity").notNull().default(0),
    unitCost: int("unitCost").notNull(),
    total: int("total").notNull(),
  },
  table => [index("purchase_order_items_order_idx").on(table.purchaseOrderId)],
);

export const inventoryMovements = mysqlTable(
  "inventoryMovements",
  {
    id: int("id").autoincrement().primaryKey(),
    productId: int("productId").notNull().references(() => products.id),
    type: mysqlEnum("type", ["entrada", "saida", "ajuste"]).notNull(),
    quantity: int("quantity").notNull(),
    sourceType: mysqlEnum("sourceType", ["venda", "pedido_fornecedor", "ajuste", "devolucao"]).notNull(),
    sourceId: int("sourceId"),
    notes: text("notes"),
    createdByUserId: int("createdByUserId").notNull().references(() => users.id),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("inventory_movements_product_idx").on(table.productId), index("inventory_movements_created_idx").on(table.createdAt)],
);

export const userPermissions = mysqlTable(
  "userPermissions",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    permission: varchar("permission", { length: 120 }).notNull(),
    granted: boolean("granted").notNull().default(true),
    grantedByUserId: int("grantedByUserId").references(() => users.id),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [uniqueIndex("user_permissions_unique").on(table.userId, table.permission)],
);

export const auditLogs = mysqlTable(
  "auditLogs",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id),
    action: varchar("action", { length: 120 }).notNull(),
    entityType: varchar("entityType", { length: 60 }).notNull(),
    entityId: int("entityId"),
    previousValue: text("previousValue"),
    newValue: text("newValue"),
    notes: text("notes"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("audit_logs_user_idx").on(table.userId), index("audit_logs_created_idx").on(table.createdAt), index("audit_logs_entity_idx").on(table.entityType, table.entityId)],
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
