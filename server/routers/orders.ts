import { TRPCError } from "@trpc/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { logAudit } from "./permissions";
import {
  customerOrderItems,
  customerOrders,
  inventoryMovements,
  sales,
  products,
  purchaseOrderItems,
  purchaseOrders,
  users,
} from "../../drizzle/schema";
import { calculateTotal, makeDocumentNumber } from "../commerce-utils";
import { getDb, listCustomerOrders, listPurchaseOrders, listUsers } from "../db";
import { hashPassword } from "../local-auth";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível." });
  return db;
}

const orderItemInput = z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive() });
const customerOrderStatus = z.enum(["novo", "confirmado", "separando", "pronto", "entregue", "cancelado"]);

export const customerOrdersRouter = router({
  list: protectedProcedure.query(({ ctx }) => listCustomerOrders(ctx.user.id, ctx.user.role === "admin")),
  create: protectedProcedure.input(z.object({
    customerId: z.number().int().positive(),
    sellerId: z.number().int().positive().optional(),
    dueAt: z.date().optional().nullable(),
    discount: z.number().int().min(0).default(0),
    notes: z.string().trim().max(2000).optional().nullable(),
    items: z.array(orderItemInput).min(1),
  })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const sellerId = ctx.user.role === "admin" ? input.sellerId ?? ctx.user.id : ctx.user.id;
    const result = await db.transaction(async tx => {
      const lines: Array<{ productId: number; quantity: number; unitPrice: number; total: number }> = [];
      for (const requested of input.items) {
        const selected = await tx.select().from(products).where(eq(products.id, requested.productId)).limit(1);
        const product = selected[0];
        if (!product || !product.active) throw new TRPCError({ code: "BAD_REQUEST", message: "Um produto selecionado não está disponível." });
        lines.push({ productId: product.id, quantity: requested.quantity, unitPrice: product.salePrice, total: product.salePrice * requested.quantity });
      }
      let amounts;
      try {
        amounts = calculateTotal(lines, input.discount);
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Valores inválidos." });
      }
      const number = makeDocumentNumber("PED");
      const [orderResult] = await tx.insert(customerOrders).values({
        number,
        customerId: input.customerId,
        sellerId,
        subtotal: amounts.subtotal,
        discount: input.discount,
        total: amounts.total,
        dueAt: input.dueAt ?? null,
        notes: input.notes ?? null,
      });
      const orderId = Number(orderResult.insertId);
      await tx.insert(customerOrderItems).values(lines.map(line => ({ ...line, customerOrderId: orderId })));
      return { id: orderId, number };
    });
    return result;
  }),
  updateStatus: protectedProcedure.input(z.object({ id: z.number().int().positive(), status: customerOrderStatus })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const existing = await db.select({ sellerId: customerOrders.sellerId }).from(customerOrders).where(eq(customerOrders.id, input.id)).limit(1);
    const order = existing[0];
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "Pedido não encontrado." });
    if (ctx.user.role !== "admin" && order.sellerId !== ctx.user.id) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Você só pode atualizar pedidos atribuídos a você." });
    }
    await db.update(customerOrders).set({ status: input.status }).where(eq(customerOrders.id, input.id));
    return { success: true };
  }),
  update: protectedProcedure.input(z.object({
    id: z.number().int().positive(),
    customerId: z.number().int().positive(),
    dueAt: z.date().optional().nullable(),
    discount: z.number().int().min(0).default(0),
    notes: z.string().trim().max(2000).optional().nullable(),
    items: z.array(orderItemInput).min(1),
  })).mutation(async ({ ctx, input }) => {
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Somente o administrador master pode editar pedidos de clientes." });
    const db = await requireDb();
    const existing = await db.select().from(customerOrders).where(eq(customerOrders.id, input.id)).limit(1);
    if (!existing[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Pedido não encontrado." });
    const existingItems = await db.select().from(customerOrderItems).where(eq(customerOrderItems.customerOrderId, input.id));
    const previousValue = JSON.stringify({ order: existing[0], items: existingItems });
    await db.transaction(async tx => {
      await tx.delete(customerOrderItems).where(eq(customerOrderItems.customerOrderId, input.id));
      const lines: Array<{ productId: number; quantity: number; unitPrice: number; total: number }> = [];
      for (const requested of input.items) {
        const selected = await tx.select().from(products).where(eq(products.id, requested.productId)).limit(1);
        const product = selected[0];
        if (!product || !product.active) throw new TRPCError({ code: "BAD_REQUEST", message: "Um produto selecionado não está disponível." });
        lines.push({ productId: product.id, quantity: requested.quantity, unitPrice: product.salePrice, total: product.salePrice * requested.quantity });
      }
      let amounts;
      try { amounts = calculateTotal(lines, input.discount); } catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Valores inválidos." }); }
      await tx.update(customerOrders).set({ customerId: input.customerId, discount: input.discount, subtotal: amounts.subtotal, total: amounts.total, dueAt: input.dueAt ?? null, notes: input.notes ?? null }).where(eq(customerOrders.id, input.id));
      await tx.insert(customerOrderItems).values(lines.map(line => ({ ...line, customerOrderId: input.id })));
    });
    await logAudit({ userId: ctx.user.id, action: "customerOrder.update", entityType: "customerOrder", entityId: input.id, previousValue, newValue: JSON.stringify(input) });
    return { success: true };
  }),
  remove: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Somente o administrador master pode excluir pedidos de clientes." });
    const db = await requireDb();
    const existing = await db.select().from(customerOrders).where(eq(customerOrders.id, input.id)).limit(1);
    if (!existing[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Pedido não encontrado." });
    const existingItems = await db.select().from(customerOrderItems).where(eq(customerOrderItems.customerOrderId, input.id));
    const previousValue = JSON.stringify({ order: existing[0], items: existingItems });
    await db.transaction(async tx => {
      await tx.delete(customerOrderItems).where(eq(customerOrderItems.customerOrderId, input.id));
      await tx.delete(customerOrders).where(eq(customerOrders.id, input.id));
    });
    await logAudit({ userId: ctx.user.id, action: "customerOrder.delete", entityType: "customerOrder", entityId: input.id, previousValue });
    return { success: true };
  }),
});

export const purchaseOrdersRouter = router({
  list: adminProcedure.input(z.object({ status: z.enum(["rascunho", "enviado", "parcial", "recebido", "cancelado"]).optional(), supplierId: z.number().int().positive().optional(), from: z.string().optional(), to: z.string().optional(), trashed: z.boolean().optional() }).optional()).query(({ input }) => listPurchaseOrders({ ...input, from: input?.from ? new Date(`${input.from}T00:00:00`) : undefined, to: input?.to ? new Date(`${input.to}T23:59:59`) : undefined })),
  markSent: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
    const db = await requireDb();
    const result = await db
      .update(purchaseOrders)
      .set({ status: "enviado" })
      .where(eq(purchaseOrders.id, input.id));
    if (result[0].affectedRows === 0) throw new TRPCError({ code: "NOT_FOUND", message: "Pedido de compra não encontrado." });
    return { success: true };
  }),
  get: adminProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
    const db = await requireDb();
    const purchase = await db
      .select({
        id: purchaseOrders.id,
        number: purchaseOrders.number,
        status: purchaseOrders.status,
        supplierId: purchaseOrders.supplierId,
        dueAt: purchaseOrders.dueAt,
        notes: purchaseOrders.notes,
        supplierName: (await import("../../drizzle/schema")).suppliers.businessName,
      })
      .from(purchaseOrders)
      .innerJoin((await import("../../drizzle/schema")).suppliers, eq(purchaseOrders.supplierId, (await import("../../drizzle/schema")).suppliers.id))
      .where(eq(purchaseOrders.id, input.id))
      .limit(1);
    if (!purchase[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Pedido de compra não encontrado." });
    const items = await db
      .select({
        id: purchaseOrderItems.id,
        productId: purchaseOrderItems.productId,
        orderedQuantity: purchaseOrderItems.orderedQuantity,
        receivedQuantity: purchaseOrderItems.receivedQuantity,
        unitCost: purchaseOrderItems.unitCost,
        productName: products.name,
      })
      .from(purchaseOrderItems)
      .innerJoin(products, eq(purchaseOrderItems.productId, products.id))
      .where(eq(purchaseOrderItems.purchaseOrderId, input.id));
    return { ...purchase[0], items };
  }),
  create: adminProcedure.input(z.object({
    supplierId: z.number().int().positive(),
    dueAt: z.date().optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
    items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive(), unitCost: z.number().int().min(0) })).min(1),
  })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const lines = input.items.map(item => ({ productId: item.productId, orderedQuantity: item.quantity, receivedQuantity: 0, unitCost: item.unitCost, total: item.unitCost * item.quantity }));
    const amounts = calculateTotal(lines.map(line => ({ quantity: line.orderedQuantity, unitPrice: line.unitCost })));
    const number = makeDocumentNumber("CMP");
    const [orderResult] = await db.insert(purchaseOrders).values({
      number,
      supplierId: input.supplierId,
      createdByUserId: ctx.user.id,
      subtotal: amounts.subtotal,
      total: amounts.total,
      dueAt: input.dueAt ?? null,
      notes: input.notes ?? null,
    });
    const purchaseOrderId = Number(orderResult.insertId);
    await db.insert(purchaseOrderItems).values(lines.map(line => ({ ...line, purchaseOrderId })));
    return { id: purchaseOrderId, number };
  }),
  remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
    const db = await requireDb();
    const selected = await db.select({ id: purchaseOrders.id, status: purchaseOrders.status, number: purchaseOrders.number }).from(purchaseOrders).where(eq(purchaseOrders.id, input.id)).limit(1);
    const order = selected[0];
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "Pedido de compra não encontrado." });
    if (order.status === "recebido" || order.status === "parcial") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Pedidos com recebimento não podem ser excluídos. Mantenha o histórico e ajuste o status conforme necessário." });
    }
    const [received] = await db.select({ count: sql<number>`count(*)` }).from(purchaseOrderItems).where(and(eq(purchaseOrderItems.purchaseOrderId, input.id), sql`${purchaseOrderItems.receivedQuantity} > 0`));
    const [movements] = await db.select({ count: sql<number>`count(*)` }).from(inventoryMovements).where(and(eq(inventoryMovements.sourceType, "pedido_fornecedor"), eq(inventoryMovements.sourceId, input.id)));
    if (Number(received?.count ?? 0) > 0 || Number(movements?.count ?? 0) > 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Este pedido possui recebimento ou movimentação de estoque e não pode ser excluído." });
    }
    await db.update(purchaseOrders).set({ deletedAt: new Date() }).where(eq(purchaseOrders.id, input.id));
    return { success: true, number: order.number } as const;
  }),
  restore: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
    const db = await requireDb();
    const selected = await db.select({ id: purchaseOrders.id, deletedAt: purchaseOrders.deletedAt, number: purchaseOrders.number }).from(purchaseOrders).where(eq(purchaseOrders.id, input.id)).limit(1);
    const order = selected[0];
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "Pedido de compra não encontrado." });
    if (!order.deletedAt) throw new TRPCError({ code: "BAD_REQUEST", message: "Este pedido já está ativo." });
    await db.update(purchaseOrders).set({ deletedAt: null }).where(eq(purchaseOrders.id, input.id));
    return { success: true, number: order.number } as const;
  }),
  update: adminProcedure.input(z.object({
    id: z.number().int().positive(),
    supplierId: z.number().int().positive(),
    dueAt: z.date().optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
    items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive(), unitCost: z.number().int().min(0) })).min(1),
  })).mutation(async ({ input }) => {
    const db = await requireDb();
    await db.transaction(async tx => {
      const existing = await tx.select({ id: purchaseOrders.id, status: purchaseOrders.status, subtotal: purchaseOrders.subtotal, total: purchaseOrders.total }).from(purchaseOrders).where(eq(purchaseOrders.id, input.id)).limit(1);
      const order = existing[0];
      if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "Pedido de compra não encontrado." });
      if (order.status === "recebido" || order.status === "cancelado") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Pedidos recebidos ou cancelados não podem ser editados." });
      }
      const currentItems = await tx.select({ id: purchaseOrderItems.id, productId: purchaseOrderItems.productId, receivedQuantity: purchaseOrderItems.receivedQuantity }).from(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, input.id));
      for (const current of currentItems) {
        const replacement = input.items.find(item => item.productId === current.productId);
        if (!replacement || replacement.quantity < current.receivedQuantity) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A edição não pode remover ou reduzir itens já recebidos." });
        }
      }
      const lines = input.items.map(item => {
        const receivedQuantity = currentItems.find(current => current.productId === item.productId)?.receivedQuantity ?? 0;
        return { ...item, receivedQuantity, total: item.quantity * item.unitCost };
      });
      const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
      const existingAdditionalCosts = Math.max(0, order.total - order.subtotal);
      await tx.update(purchaseOrders).set({ supplierId: input.supplierId, subtotal, total: subtotal + existingAdditionalCosts, dueAt: input.dueAt ?? null, notes: input.notes ?? null }).where(eq(purchaseOrders.id, input.id));
      await tx.delete(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, input.id));
      await tx.insert(purchaseOrderItems).values(lines.map(line => ({ purchaseOrderId: input.id, productId: line.productId, orderedQuantity: line.quantity, receivedQuantity: line.receivedQuantity, unitCost: line.unitCost, total: line.total })));
    });
    return { success: true } as const;
  }),
  receive: adminProcedure.input(z.object({
    id: z.number().int().positive(),
    items: z.array(z.object({ itemId: z.number().int().positive(), quantity: z.number().int().positive() })).min(1),
  })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    await db.transaction(async tx => {
      const existingItems = await tx.select().from(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, input.id));
      if (!existingItems.length) throw new TRPCError({ code: "NOT_FOUND", message: "Pedido de compra não encontrado." });
      for (const receipt of input.items) {
        const item = existingItems.find(current => current.id === receipt.itemId);
        if (!item) throw new TRPCError({ code: "BAD_REQUEST", message: "Item de recebimento inválido." });
        if (item.receivedQuantity + receipt.quantity > item.orderedQuantity) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O recebimento não pode exceder a quantidade pedida." });
        }
        await tx.update(purchaseOrderItems).set({ receivedQuantity: item.receivedQuantity + receipt.quantity }).where(eq(purchaseOrderItems.id, item.id));
        await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${receipt.quantity}`, costPrice: item.unitCost }).where(eq(products.id, item.productId));
        await tx.insert(inventoryMovements).values({
          productId: item.productId,
          type: "entrada",
          quantity: receipt.quantity,
          sourceType: "pedido_fornecedor",
          sourceId: input.id,
          notes: `Recebimento do pedido de compra ${input.id}`,
          createdByUserId: ctx.user.id,
        });
      }
      const updatedItems = existingItems.map(item => {
        const receivedNow = input.items.find(receipt => receipt.itemId === item.id)?.quantity ?? 0;
        return { ...item, receivedQuantity: item.receivedQuantity + receivedNow };
      });
      const complete = updatedItems.every(item => item.receivedQuantity === item.orderedQuantity);
      await tx.update(purchaseOrders).set({ status: complete ? "recebido" : "parcial", receivedAt: complete ? new Date() : null }).where(eq(purchaseOrders.id, input.id));
    });
    return { success: true };
  }),
});

export const teamRouter = router({
  sellers: adminProcedure.query(async () => {
    const db = await requireDb();
    return db.select({ id: users.id, name: users.name, email: users.email, role: users.role }).from(users).orderBy(users.name);
  }),
  users: adminProcedure.query(() => listUsers()),
  createAdmin: adminProcedure.input(z.object({
    loginId: z.string().trim().toLowerCase().min(3).max(120).regex(/^[a-z0-9._-]+$/, "Use apenas letras minúsculas, números, ponto, hífen ou sublinhado."),
    name: z.string().trim().min(2).max(180),
    email: z.string().trim().email().max(320).nullable().optional(),
  })).mutation(async ({ input }) => {
    const db = await requireDb();
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.loginId, input.loginId)).limit(1);
    if (existing[0]) throw new TRPCError({ code: "CONFLICT", message: "Este ID de acesso já está cadastrado." });
    try {
      await db.insert(users).values({
        openId: `local:${input.loginId}`,
        loginId: input.loginId,
        passwordHash: hashPassword("senha123@"),
        mustChangePassword: true,
        active: true,
        name: input.name,
        email: input.email || null,
        loginMethod: "local",
        role: "admin",
      });
    } catch (error) {
      if (String(error).toLowerCase().includes("duplicate")) {
        throw new TRPCError({ code: "CONFLICT", message: "Este ID de acesso já está cadastrado." });
      }
      throw error;
    }
    return { success: true, temporaryPassword: "senha123@" } as const;
  }),
  updateRole: adminProcedure.input(z.object({ id: z.number().int().positive(), role: z.enum(["admin", "user"]) })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const selected = await db.select({ id: users.id, role: users.role, active: users.active, name: users.name }).from(users).where(eq(users.id, input.id)).limit(1);
    const target = selected[0];
    if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
    if (target.role === input.role) return { success: true } as const;
    if (target.role === "admin" && target.active && input.role === "user") {
      const [activeAdminCount] = await db.select({ count: sql<number>`count(*)` }).from(users).where(and(eq(users.role, "admin"), eq(users.active, true)));
      if (Number(activeAdminCount?.count ?? 0) <= 1) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A Bia Beauty precisa manter pelo menos um administrador ativo." });
      }
    }
    await db.update(users).set({ role: input.role, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, input.id));
    if (target.id === ctx.user.id && input.role === "user") {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Seu acesso administrativo foi removido. Faça login novamente." });
    }
    return { success: true } as const;
  }),
  resetPassword: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    if (input.id === ctx.user.id) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Para redefinir sua própria senha, use o menu de primeiro acesso ou a troca de senha." });
    }
    const selected = await db.select({ id: users.id }).from(users).where(eq(users.id, input.id)).limit(1);
    if (!selected[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
    await db.update(users).set({ passwordHash: hashPassword("senha123@"), mustChangePassword: true, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, input.id));
    return { success: true, temporaryPassword: "senha123@" } as const;
  }),
  deleteUser: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    if (input.id === ctx.user.id) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Você não pode excluir o próprio usuário." });
    }
    const selected = await db.select({ id: users.id, role: users.role, active: users.active, name: users.name, loginId: users.loginId }).from(users).where(eq(users.id, input.id)).limit(1);
    const target = selected[0];
    if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
    if (target.role === "admin" && target.active) {
      const [activeAdminCount] = await db.select({ count: sql<number>`count(*)` }).from(users).where(and(eq(users.role, "admin"), eq(users.active, true)));
      if (Number(activeAdminCount?.count ?? 0) <= 1) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A Bia Beauty precisa manter pelo menos um administrador ativo." });
      }
    }
    const [salesCount] = await db.select({ count: sql<number>`count(*)` }).from(sales).where(eq(sales.sellerId, input.id));
    const [customerOrdersCount] = await db.select({ count: sql<number>`count(*)` }).from(customerOrders).where(eq(customerOrders.sellerId, input.id));
    const [purchaseOrdersCount] = await db.select({ count: sql<number>`count(*)` }).from(purchaseOrders).where(eq(purchaseOrders.createdByUserId, input.id));
    const [inventoryCount] = await db.select({ count: sql<number>`count(*)` }).from(inventoryMovements).where(eq(inventoryMovements.createdByUserId, input.id));
    const hasHistory = [salesCount, customerOrdersCount, purchaseOrdersCount, inventoryCount].some(row => Number(row?.count ?? 0) > 0);
    if (hasHistory) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Este usuário possui histórico de vendas, pedidos ou estoque. Desative o acesso em vez de excluir a conta." });
    }
    const result = await db.delete(users).where(eq(users.id, input.id));
    if (result[0].affectedRows === 0) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
    return { success: true, deletedUser: target.name || target.loginId || "Usuário" } as const;
  }),
  updateActive: adminProcedure.input(z.object({ id: z.number().int().positive(), active: z.boolean() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const selected = await db.select({ id: users.id, role: users.role, active: users.active }).from(users).where(eq(users.id, input.id)).limit(1);
    const target = selected[0];
    if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
    if (target.active === input.active) return { success: true } as const;
    if (target.role === "admin" && target.active && !input.active) {
      const [activeAdminCount] = await db.select({ count: sql<number>`count(*)` }).from(users).where(and(eq(users.role, "admin"), eq(users.active, true)));
      if (Number(activeAdminCount?.count ?? 0) <= 1) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A Bia Beauty precisa manter pelo menos um administrador ativo." });
      }
    }
    await db.update(users).set({ active: input.active, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, input.id));
    if (target.id === ctx.user.id && !input.active) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Seu acesso foi desativado. Faça login novamente." });
    }
    return { success: true } as const;
  }),
});
