import { TRPCError } from "@trpc/server";
import { and, eq, like, sql } from "drizzle-orm";
import { z } from "zod";
import { categories, customerOrderItems, inventoryMovements, products, purchaseOrderItems, saleItems } from "../../drizzle/schema";
import { getDb, listCatalog, listCategories, listCustomers, listPublicCatalog, listSuppliers } from "../db";
import { getInventoryDelta } from "../commerce-utils";
import { nextSku, skuPrefix } from "../product-sku";
import { productImageKey } from "../asset-paths";
import { hasProductDependencies, PRODUCT_DELETE_CONFLICT_MESSAGE } from "../product-management";
import { storagePut } from "../storage";
import { logAudit } from "./permissions";
import sharp from "sharp";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "../_core/trpc";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível." });
  return db;
}

export function validateImageUpload(mimeType: string, byteLength: number) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) throw new TRPCError({ code: "BAD_REQUEST", message: "Use uma imagem JPG, PNG ou WEBP." });
  if (byteLength > 5 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "A imagem deve ter no máximo 5 MB." });
}

export function validatePrices(salePrice: number, discountPrice?: number | null) {
  if (discountPrice !== null && discountPrice !== undefined && discountPrice >= salePrice) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "O preço promocional deve ser menor que o preço de venda." });
  }
}

const productInput = z.object({
  sku: z.string().trim().min(2).max(64),
  name: z.string().trim().min(2).max(180),
  brand: z.string().trim().max(120).optional().nullable(),
  description: z.string().trim().max(4000).optional().nullable(),
  ingredients: z.string().trim().max(4000).optional().nullable(),
  categoryId: z.number().int().positive().optional().nullable(),
  salePrice: z.number().int().min(0),
  discountPrice: z.number().int().min(0).optional().nullable(),
  costPrice: z.number().int().min(0),
  minStock: z.number().int().min(0),
  active: z.boolean().default(true),
});

const importRowSchema = z.object({
  sku: z.string().trim().max(64).optional().nullable(),
  description: z.string().trim().min(2).max(180),
  quantity: z.number().int().min(0),
  salePrice: z.number().int().min(0),
  costPrice: z.number().int().min(0),
});

const importPreviewSchema = z.object({ rows: z.array(importRowSchema).min(1).max(1000) });

export const catalogRouter = router({
  products: router({
    list: protectedProcedure.query(() => listCatalog()),
    publicList: publicProcedure.query(() => listPublicCatalog()),
    create: adminProcedure.input(productInput.extend({ sku: z.string().trim().min(2).max(64).optional(), initialStock: z.number().int().min(0).default(0) })).mutation(async ({ ctx, input }) => {
      validatePrices(input.salePrice, input.discountPrice);
      const db = await requireDb();
      const existing = input.sku ? [] : await db.select({ sku: products.sku }).from(products).where(like(products.sku, `${skuPrefix(input.name)}-%`));
      const { initialStock, sku, ...productFields } = input;
      const [result] = await db.insert(products).values({ ...productFields, sku: sku || nextSku(input.name, existing.map(item => item.sku)), stockQuantity: initialStock });
      const productId = Number(result.insertId);
      if (input.initialStock > 0) {
        await db.insert(inventoryMovements).values({
          productId,
          type: "entrada",
          quantity: input.initialStock,
          sourceType: "ajuste",
          notes: "Estoque inicial no cadastro do produto",
          createdByUserId: ctx.user.id,
        });
      }
      return { id: productId, sku: sku || nextSku(input.name, existing.map(item => item.sku)) };
    }),
    uploadImage: adminProcedure.input(z.object({ id: z.number().int().positive(), fileName: z.string().trim().min(1).max(180), mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().min(100).max(7000000) })).mutation(async ({ input }) => {
      const db = await requireDb();
      const imageBuffer = Buffer.from(input.data, "base64");
      validateImageUpload(input.mimeType, imageBuffer.length);
      const resized = await sharp(imageBuffer)
        .rotate()
        .resize(800, 800, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer();
      const thumbnail = await sharp(imageBuffer)
        .rotate()
        .resize(200, 200, { fit: "cover" })
        .jpeg({ quality: 80, mozjpeg: true })
        .toBuffer();
      const stamp = Date.now();
      const upload = await storagePut(productImageKey(input.id, `${stamp}.jpg`), resized, "image/jpeg");
      const thumbUpload = await storagePut(productImageKey(input.id, `${stamp}-thumb.jpg`), thumbnail, "image/jpeg");
      await db.update(products).set({ imageUrl: upload.url, thumbnailUrl: thumbUpload.url }).where(eq(products.id, input.id));
      return { imageUrl: upload.url, thumbnailUrl: thumbUpload.url };
    }),
    updatePrices: adminProcedure.input(z.object({ id: z.number().int().positive(), salePrice: z.number().int().min(0), discountPrice: z.number().int().min(0).optional().nullable() })).mutation(async ({ input }) => {
      validatePrices(input.salePrice, input.discountPrice);
      const db = await requireDb();
      await db.update(products).set({ salePrice: input.salePrice, discountPrice: input.discountPrice ?? null }).where(eq(products.id, input.id));
      return { success: true };
    }),
    update: adminProcedure.input(productInput.extend({ id: z.number().int().positive() })).mutation(async ({ input }) => {
      validatePrices(input.salePrice, input.discountPrice);
      const db = await requireDb();
      const { id, ...changes } = input;
      const existing = await db.select({ id: products.id }).from(products).where(eq(products.id, id)).limit(1);
      if (!existing[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Produto não encontrado." });
      await db.update(products).set(changes).where(eq(products.id, id));
      return { success: true };
    }),
    removeBulk: adminProcedure.input(z.object({ ids: z.array(z.number().int().positive()).min(1) })).mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      const results = { removed: 0, skipped: 0, errors: [] as string[] };
      for (const id of input.ids) {
        try {
          const existing = await db.select({ id: products.id, name: products.name }).from(products).where(eq(products.id, id)).limit(1);
          if (!existing[0]) { results.skipped++; continue; }
          const dependencies = await Promise.all([
            db.select({ id: saleItems.id }).from(saleItems).where(eq(saleItems.productId, id)).limit(1),
            db.select({ id: customerOrderItems.id }).from(customerOrderItems).where(eq(customerOrderItems.productId, id)).limit(1),
            db.select({ id: purchaseOrderItems.id }).from(purchaseOrderItems).where(eq(purchaseOrderItems.productId, id)).limit(1),
            db.select({ id: inventoryMovements.id }).from(inventoryMovements).where(eq(inventoryMovements.productId, id)).limit(1),
          ]);
          if (hasProductDependencies(dependencies.map(rows => rows.length))) {
            results.skipped++;
            results.errors.push(existing[0].name);
            continue;
          }
          await db.delete(products).where(eq(products.id, id));
          await logAudit({ userId: ctx.user.id, action: "product.delete", entityType: "product", entityId: id });
          results.removed++;
        } catch { results.skipped++; }
      }
      return results;
    }),
    remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
      const db = await requireDb();
      const existing = await db.select({ id: products.id }).from(products).where(eq(products.id, input.id)).limit(1);
      if (!existing[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Produto não encontrado." });
      const dependencies = await Promise.all([
        db.select({ id: saleItems.id }).from(saleItems).where(eq(saleItems.productId, input.id)).limit(1),
        db.select({ id: customerOrderItems.id }).from(customerOrderItems).where(eq(customerOrderItems.productId, input.id)).limit(1),
        db.select({ id: purchaseOrderItems.id }).from(purchaseOrderItems).where(eq(purchaseOrderItems.productId, input.id)).limit(1),
        db.select({ id: inventoryMovements.id }).from(inventoryMovements).where(eq(inventoryMovements.productId, input.id)).limit(1),
      ]);
      if (hasProductDependencies(dependencies.map(rows => rows.length))) {
        throw new TRPCError({ code: "CONFLICT", message: PRODUCT_DELETE_CONFLICT_MESSAGE });
      }
      await db.delete(products).where(eq(products.id, input.id));
      return { success: true } as const;
    }),
    importPreview: adminProcedure.input(importPreviewSchema).mutation(async ({ input }) => {
      const db = await requireDb();
      const results = [] as Array<{
        index: number;
        sku: string | null;
        description: string;
        quantity: number;
        salePrice: number;
        costPrice: number;
        status: "novo" | "existente" | "erro";
        existingId: number | null;
        existingSku: string | null;
        currentStock: number | null;
        newStock: number | null;
        generatedSku: string | null;
        error: string | null;
      }>;
      const seen = new Map<string, number>();
      for (let index = 0; index < input.rows.length; index++) {
        const row = input.rows[index];
        const description = row.description.trim();
        const sku = row.sku?.trim() || null;
        const key = (sku ?? description).toLowerCase();
        if (seen.has(key)) {
          results.push({ index, sku, description, quantity: row.quantity, salePrice: row.salePrice, costPrice: row.costPrice, status: "erro", existingId: null, existingSku: null, currentStock: null, newStock: null, generatedSku: null, error: "Linha duplicada dentro da própria planilha." });
          continue;
        }
        seen.set(key, index);
        let existing = null as { id: number; sku: string; stockQuantity: number } | null;
        if (sku) {
          const rows = await db.select({ id: products.id, sku: products.sku, stockQuantity: products.stockQuantity }).from(products).where(eq(products.sku, sku)).limit(1);
          existing = rows[0] ?? null;
        }
        if (!existing) {
          const rows = await db.select({ id: products.id, sku: products.sku, stockQuantity: products.stockQuantity }).from(products).where(eq(products.name, description)).limit(1);
          existing = rows[0] ?? null;
        }
        if (existing) {
          results.push({ index, sku, description, quantity: row.quantity, salePrice: row.salePrice, costPrice: row.costPrice, status: "existente", existingId: existing.id, existingSku: existing.sku, currentStock: existing.stockQuantity, newStock: existing.stockQuantity + row.quantity, generatedSku: null, error: null });
        } else {
          const siblings = await db.select({ sku: products.sku }).from(products).where(like(products.sku, `${skuPrefix(description)}-%`));
          const generatedSku = sku ?? nextSku(description, siblings.map(item => item.sku));
          results.push({ index, sku, description, quantity: row.quantity, salePrice: row.salePrice, costPrice: row.costPrice, status: "novo", existingId: null, existingSku: null, currentStock: null, newStock: row.quantity, generatedSku, error: null });
        }
      }
      return { rows: results, totalNew: results.filter(r => r.status === "novo").length, totalExisting: results.filter(r => r.status === "existente").length, totalErrors: results.filter(r => r.status === "erro").length };
    }),
    importConfirm: adminProcedure.input(importPreviewSchema).mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      const summary = { created: 0, updated: 0, skipped: 0, errors: 0 };
      const seen = new Map<string, number>();
      for (const row of input.rows) {
        const description = row.description.trim();
        const sku = row.sku?.trim() || null;
        const key = (sku ?? description).toLowerCase();
        if (seen.has(key)) { summary.errors += 1; continue; }
        seen.set(key, 0);
        let existing = null as { id: number; stockQuantity: number } | null;
        if (sku) {
          const rows = await db.select({ id: products.id, stockQuantity: products.stockQuantity }).from(products).where(eq(products.sku, sku)).limit(1);
          existing = rows[0] ?? null;
        }
        if (!existing) {
          const rows = await db.select({ id: products.id, stockQuantity: products.stockQuantity }).from(products).where(eq(products.name, description)).limit(1);
          existing = rows[0] ?? null;
        }
        if (existing) {
          await db.transaction(async tx => {
            await tx.update(products).set({ costPrice: row.costPrice, salePrice: row.salePrice, stockQuantity: sql`${products.stockQuantity} + ${row.quantity}` }).where(eq(products.id, existing!.id));
            if (row.quantity > 0) {
              await tx.insert(inventoryMovements).values({ productId: existing!.id, type: "entrada", quantity: row.quantity, sourceType: "ajuste", notes: `Importação por planilha: ${description}`, createdByUserId: ctx.user.id });
            }
          });
          summary.updated += 1;
        } else {
          const siblings = await db.select({ sku: products.sku }).from(products).where(like(products.sku, `${skuPrefix(description)}-%`));
          const finalSku = sku ?? nextSku(description, siblings.map(item => item.sku));
          const [result] = await db.insert(products).values({ sku: finalSku, name: description, brand: null, description: null, categoryId: null, salePrice: row.salePrice, discountPrice: null, costPrice: row.costPrice, minStock: 0, active: true, stockQuantity: row.quantity });
          const productId = Number(result.insertId);
          if (row.quantity > 0) {
            await db.insert(inventoryMovements).values({ productId, type: "entrada", quantity: row.quantity, sourceType: "ajuste", notes: `Importação por planilha: ${description}`, createdByUserId: ctx.user.id });
          }
          summary.created += 1;
        }
      }
      return summary;
    }),
  }),
  categories: router({
    list: protectedProcedure.query(() => listCategories()),
    create: adminProcedure.input(z.object({ name: z.string().trim().min(2).max(120), description: z.string().trim().max(1000).optional().nullable() })).mutation(async ({ input }) => {
      const db = await requireDb();
      const [result] = await db.insert(categories).values(input);
      return { id: Number(result.insertId) };
    }),
  }),
  customers: router({
    list: protectedProcedure.query(() => listCustomers()),
    create: protectedProcedure.input(z.object({
      name: z.string().trim().min(2).max(180),
      phone: z.string().trim().max(32).optional().nullable(),
      email: z.string().trim().max(320).optional().nullable(),
      notes: z.string().trim().max(2000).optional().nullable(),
    })).mutation(async ({ input }) => {
      const db = await requireDb();
      const [result] = await db.insert((await import("../../drizzle/schema")).customers).values(input);
      return { id: Number(result.insertId) };
    }),
  }),
  suppliers: router({
    list: adminProcedure.query(() => listSuppliers()),
    create: adminProcedure.input(z.object({
      businessName: z.string().trim().min(2).max(180),
      contactName: z.string().trim().max(180).optional().nullable(),
      phone: z.string().trim().max(32).optional().nullable(),
      email: z.string().trim().max(320).optional().nullable(),
      taxId: z.string().trim().max(32).optional().nullable(),
      notes: z.string().trim().max(2000).optional().nullable(),
    })).mutation(async ({ input }) => {
      const db = await requireDb();
      const [result] = await db.insert((await import("../../drizzle/schema")).suppliers).values(input);
      return { id: Number(result.insertId) };
    }),
  }),
  inventory: router({
    adjust: adminProcedure.input(z.object({
      productId: z.number().int().positive(),
      type: z.enum(["entrada", "saida", "ajuste"]),
      quantity: z.number().int(),
      notes: z.string().trim().min(3).max(1000),
    })).mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      const delta = getInventoryDelta(input.type, input.quantity);
      await db.transaction(async tx => {
        const item = await tx.select().from(products).where(eq(products.id, input.productId)).limit(1);
        const product = item[0];
        if (!product) throw new TRPCError({ code: "NOT_FOUND", message: "Produto não encontrado." });
        if (product.stockQuantity + delta < 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "A saída é maior do que o estoque disponível." });
        }
        await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${delta}` }).where(eq(products.id, input.productId));
        await tx.insert(inventoryMovements).values({
          productId: input.productId,
          type: input.type,
          quantity: delta,
          sourceType: "ajuste",
          notes: input.notes,
          createdByUserId: ctx.user.id,
        });
      });
      return { success: true };
    }),
    lowStock: protectedProcedure.query(async () => {
      const db = await requireDb();
      return db.select().from(products).where(and(eq(products.active, true), sql`${products.stockQuantity} <= ${products.minStock}`)).orderBy(products.stockQuantity);
    }),
  }),
});
