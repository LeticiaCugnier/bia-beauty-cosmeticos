import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { ENV } from "./_core/env";
import { sdk } from "./_core/sdk";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { getUserByLoginId, revokeLocalSessions, updateLocalPassword } from "./db";
import { hashPassword, verifyPassword } from "./local-auth";
import { systemRouter } from "./_core/systemRouter";
import { catalogRouter } from "./routers/catalog";
import { dashboardRouter } from "./routers/dashboard";
import { customerOrdersRouter, purchaseOrdersRouter, teamRouter } from "./routers/orders";
import { salesRouter } from "./routers/sales";
import { receivablesRouter } from "./routers/receivables";
import { permissionsRouter } from "./routers/permissions";
import { auditRouter } from "./routers/audit";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    login: publicProcedure.input(z.object({ loginId: z.string().trim().min(3).max(120), password: z.string().min(1).max(200) })).mutation(async ({ ctx, input }) => {
      const user = await getUserByLoginId(input.loginId);
      if (!user || !verifyPassword(input.password, user.passwordHash)) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Usuário ou senha inválidos." });
      }
      if (user.active === false) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Este acesso está desativado. Procure um administrador." });
      }
      const token = await sdk.signSession({ openId: user.openId, appId: ENV.appId, name: user.name || user.loginId || input.loginId, sessionVersion: user.sessionVersion });
      ctx.res.cookie(COOKIE_NAME, token, getSessionCookieOptions(ctx.req));
      return { success: true, mustChangePassword: user.mustChangePassword, user: { id: user.id, name: user.name, loginId: user.loginId, role: user.role } } as const;
    }),
    changePassword: protectedProcedure.input(z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(8).max(200).regex(/[A-Z]/, "A senha deve ter uma letra maiúscula.").regex(/[a-z]/, "A senha deve ter uma letra minúscula.").regex(/[0-9]/, "A senha deve ter um número.") })).mutation(async ({ ctx, input }) => {
      if (!verifyPassword(input.currentPassword, ctx.user.passwordHash)) throw new TRPCError({ code: "UNAUTHORIZED", message: "A senha informada está incorreta." });
      await updateLocalPassword(ctx.user.id, hashPassword(input.newPassword));
      return { success: true } as const;
    }),
    logout: publicProcedure.mutation(async ({ ctx }) => {
      if (ctx.user?.loginMethod === "local") await revokeLocalSessions(ctx.user.id);
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  dashboard: dashboardRouter,
  catalog: catalogRouter,
  sales: salesRouter,
  receivables: receivablesRouter,
  customerOrders: customerOrdersRouter,
  purchaseOrders: purchaseOrdersRouter,
  team: teamRouter,
  permissions: permissionsRouter,
  audit: auditRouter,
});

export type AppRouter = typeof appRouter;
