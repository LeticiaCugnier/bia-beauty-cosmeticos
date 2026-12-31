import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { inventoryMovements, products, saleItems, sales } from "../../drizzle/schema";
import { assertAvailableStock, calculateTotal, makeDocumentNumber } from "../commerce-utils";
import { getDb, listSales } from "../db";
import { getSaleDetails } from "../db";
import { protectedProcedure, router } from "../_core/trpc";
import { logAudit } from "./permissions";

const saleItemInput = z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive() });

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível." });
  return db;
}

export const salesRouter = router({
  list: protectedProcedure.query(({ ctx }) => listSales(ctx.user.id, ctx.user.role === "admin")),
  getDetails: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Somente o administrador master pode visualizar os detalhes da venda para edição." });
    const details = await getSaleDetails(input.id);
    if (!details) throw new TRPCError({ code: "NOT_FOUND", message: "Venda não encontrada." });
    return details;
  }),
  create: protectedProcedure.input(z.object({
    customerId: z.number().int().positive().optional().nullable(),
    paymentMethod: z.enum(["pix", "dinheiro", "cartao_credito", "cartao_debito", "boleto", "transferencia", "outro"]),
    discount: z.number().int().min(0).default(0),
    notes: z.string().trim().max(2000).optional().nullable(),
    items: z.array(saleItemInput).min(1),
  })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const result = await db.transaction(async tx => {
      const lines: Array<{ productId: number; quantity: number; unitPrice: number; total: number }> = [];
      for (const requested of input.items) {
        const selected = await tx.select().from(products).where(eq(products.id, requested.productId)).limit(1);
        const product = selected[0];
        if (!product || !product.active) throw new TRPCError({ code: "BAD_REQUEST", message: "Um produto selecionado não está disponível." });
        try {
          assertAvailableStock(product.stockQuantity, requested.quantity, product.name);
        } catch (error) {
          throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Estoque insuficiente." });
        }
        lines.push({ productId: product.id, quantity: requested.quantity, unitPrice: product.salePrice, total: product.salePrice * requested.quantity });
      }
      let amounts;
      try {
        amounts = calculateTotal(lines, input.discount);
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Valores inválidos." });
      }
      const number = makeDocumentNumber("VND");
      const [saleResult] = await tx.insert(sales).values({
        number,
        customerId: input.customerId ?? null,
        sellerId: ctx.user.id,
        paymentMethod: input.paymentMethod,
        subtotal: amounts.subtotal,
        discount: input.discount,
        total: amounts.total,
        notes: input.notes ?? null,
      });
      const saleId = Number(saleResult.insertId);
      await tx.insert(saleItems).values(lines.map(line => ({ ...line, saleId })));
      for (const line of lines) {
        await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} - ${line.quantity}` }).where(eq(products.id, line.productId));
        await tx.insert(inventoryMovements).values({
          productId: line.productId,
          type: "saida",
          quantity: -line.quantity,
          sourceType: "venda",
          sourceId: saleId,
          notes: `Venda ${saleId}`,
          createdByUserId: ctx.user.id,
        });
      }
      return { id: saleId, number };
    });
    return result;
  }),
  update: protectedProcedure.input(z.object({
    id: z.number().int().positive(),
    customerId: z.number().int().positive().optional().nullable(),
    paymentMethod: z.enum(["pix", "dinheiro", "cartao_credito", "cartao_debito", "boleto", "transferencia", "outro"]),
    discount: z.number().int().min(0).default(0),
    notes: z.string().trim().max(2000).optional().nullable(),
    items: z.array(saleItemInput).min(1),
  })).mutation(async ({ ctx, input }) => {
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Somente o administrador master pode editar vendas." });
    const db = await requireDb();
    const existing = await db.select().from(sales).where(eq(sales.id, input.id)).limit(1);
    if (!existing[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Venda não encontrada." });
    const existingItems = await db.select().from(saleItems).where(eq(saleItems.saleId, input.id));
    const previousValue = JSON.stringify({ sale: existing[0], items: existingItems });
    await db.transaction(async tx => {
      for (const item of existingItems) {
        await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${item.quantity}` }).where(eq(products.id, item.productId));
      }
      await tx.delete(saleItems).where(eq(saleItems.saleId, input.id));
      const lines: Array<{ productId: number; quantity: number; unitPrice: number; total: number }> = [];
      for (const requested of input.items) {
        const selected = await tx.select().from(products).where(eq(products.id, requested.productId)).limit(1);
        const product = selected[0];
        if (!product || !product.active) throw new TRPCError({ code: "BAD_REQUEST", message: "Um produto selecionado não está disponível." });
        try { assertAvailableStock(product.stockQuantity, requested.quantity, product.name); } catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Estoque insuficiente." }); }
        lines.push({ productId: product.id, quantity: requested.quantity, unitPrice: product.salePrice, total: product.salePrice * requested.quantity });
      }
      let amounts;
      try { amounts = calculateTotal(lines, input.discount); } catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Valores inválidos." }); }
      await tx.update(sales).set({ customerId: input.customerId ?? null, paymentMethod: input.paymentMethod, discount: input.discount, subtotal: amounts.subtotal, total: amounts.total, notes: input.notes ?? null }).where(eq(sales.id, input.id));
      await tx.insert(saleItems).values(lines.map(line => ({ ...line, saleId: input.id })));
      for (const line of lines) {
        await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} - ${line.quantity}` }).where(eq(products.id, line.productId));
      }
    });
    await logAudit({ userId: ctx.user.id, action: "sale.update", entityType: "sale", entityId: input.id, previousValue, newValue: JSON.stringify(input) });
    return { success: true };
  }),
  remove: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Somente o administrador master pode excluir vendas." });
    const db = await requireDb();
    const existing = await db.select().from(sales).where(eq(sales.id, input.id)).limit(1);
    if (!existing[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Venda não encontrada." });
    const existingItems = await db.select().from(saleItems).where(eq(saleItems.saleId, input.id));
    const previousValue = JSON.stringify({ sale: existing[0], items: existingItems });
    await db.transaction(async tx => {
      for (const item of existingItems) {
        await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${item.quantity}` }).where(eq(products.id, item.productId));
        await tx.insert(inventoryMovements).values({ productId: item.productId, type: "entrada", quantity: item.quantity, sourceType: "devolucao", sourceId: input.id, notes: `Reversão da venda ${existing[0].number}`, createdByUserId: ctx.user.id });
      }
      await tx.delete(saleItems).where(eq(saleItems.saleId, input.id));
      await tx.delete(sales).where(eq(sales.id, input.id));
    });
    await logAudit({ userId: ctx.user.id, action: "sale.delete", entityType: "sale", entityId: input.id, previousValue });
    return { success: true };
  }),
});
