import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auditLogs, userPermissions, users } from "../../drizzle/schema";
import { getDb } from "../db";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível." });
  return db;
}

export const PERMISSION_KEYS = [
  "dashboard.visualizar",
  "produtos.visualizar", "produtos.criar", "produtos.editar", "produtos.excluir",
  "produtos.importar", "estoque.alterar", "custos.visualizar",
  "vendas.visualizar", "vendas.criar", "vendas.editar", "vendas.excluir", "vendas.cancelar",
  "pedidos.visualizar", "pedidos.criar", "pedidos.editar", "pedidos.alterar_status", "pedidos.excluir",
  "vitrine.visualizar", "vitrine.editar", "vitrine.alterar_precos", "vitrine.editar_descricao", "vitrine.gerenciar_produtos",
  "usuarios.visualizar", "usuarios.criar", "usuarios.editar", "usuarios.desabilitar", "usuarios.alterar_permissoes",
  "configuracoes.acessar", "permissoes.gerenciar",
] as const;

export const MASTER_ONLY_KEYS = [
  "usuarios.excluir", "vendas.excluir", "pedidos.excluir", "permissoes.gerenciar",
] as const;

export type PermissionKey = typeof PERMISSION_KEYS[number];

export async function hasPermission(userId: number, permission: PermissionKey): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const rows = await db.select({ granted: userPermissions.granted }).from(userPermissions)
    .where(eq(userPermissions.userId, userId)).limit(1);
  if (!rows[0]) return true; // default: allow if no explicit permission set
  return rows[0].granted;
}

export async function logAudit(opts: {
  userId: number; action: string; entityType: string;
  entityId?: number; previousValue?: string; newValue?: string; notes?: string;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(auditLogs).values({
    userId: opts.userId,
    action: opts.action,
    entityType: opts.entityType,
    entityId: opts.entityId ?? null,
    previousValue: opts.previousValue ?? null,
    newValue: opts.newValue ?? null,
    notes: opts.notes ?? null,
  });
}

export const permissionsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Acesso restrito ao administrador master." });
    const allUsers = await db.select({ id: users.id, name: users.name, loginId: users.loginId, role: users.role }).from(users);
    const allPermissions = await db.select().from(userPermissions);
    return { users: allUsers, permissions: allPermissions, keys: PERMISSION_KEYS };
  }),
  toggle: adminProcedure.input(z.object({
    userId: z.number().int().positive(),
    permission: z.enum(PERMISSION_KEYS),
    granted: z.boolean(),
  })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Acesso restrito ao administrador master." });
    await db.insert(userPermissions)
      .values({ userId: input.userId, permission: input.permission, granted: input.granted, grantedByUserId: ctx.user.id })
      .onDuplicateKeyUpdate({ set: { granted: input.granted, grantedByUserId: ctx.user.id } });
    await logAudit({ userId: ctx.user.id, action: "permission.toggle", entityType: "user", entityId: input.userId, newValue: JSON.stringify({ permission: input.permission, granted: input.granted }) });
    return { success: true };
  }),
  saveAll: adminProcedure.input(z.object({
    userId: z.number().int().positive(),
    permissions: z.array(z.object({
      permission: z.enum(PERMISSION_KEYS),
      granted: z.boolean(),
    })),
  })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Acesso restrito ao administrador master." });
    // Bloquear concessão de permissões exclusivas do ADM.MASTER a outros usuários
    const targetUser = await db.select({ loginId: users.loginId }).from(users).where(eq(users.id, input.userId)).limit(1);
    if (!targetUser[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
    if (targetUser[0].loginId !== "adm.master") {
      const forbidden = input.permissions.filter(p => MASTER_ONLY_KEYS.includes(p.permission as typeof MASTER_ONLY_KEYS[number]) && p.granted);
      if (forbidden.length) throw new TRPCError({ code: "FORBIDDEN", message: `Permissões exclusivas do administrador master não podem ser concedidas: ${forbidden.map(p => p.permission).join(", ")}.` });
    }
    // Salvar todas as permissões
    for (const perm of input.permissions) {
      await db.insert(userPermissions)
        .values({ userId: input.userId, permission: perm.permission, granted: perm.granted, grantedByUserId: ctx.user.id })
        .onDuplicateKeyUpdate({ set: { granted: perm.granted, grantedByUserId: ctx.user.id } });
    }
    await logAudit({ userId: ctx.user.id, action: "permission.saveAll", entityType: "user", entityId: input.userId, newValue: JSON.stringify(input.permissions) });
    return { success: true };
  }),
  auditList: protectedProcedure.input(z.object({
    limit: z.number().int().min(1).max(200).default(50),
    entityType: z.string().optional(),
  })).query(async ({ ctx, input }) => {
    const db = await requireDb();
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Acesso restrito ao administrador master." });
    const query = db.select({
      id: auditLogs.id, userId: auditLogs.userId, action: auditLogs.action,
      entityType: auditLogs.entityType, entityId: auditLogs.entityId,
      previousValue: auditLogs.previousValue, newValue: auditLogs.newValue,
      notes: auditLogs.notes, createdAt: auditLogs.createdAt,
      userName: users.name,
    }).from(auditLogs).leftJoin(users, eq(auditLogs.userId, users.id))
      .orderBy(auditLogs.createdAt)
      .limit(input.limit);
    return query;
  }),
});
