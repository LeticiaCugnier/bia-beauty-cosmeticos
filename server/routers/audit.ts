import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { listAuditLogs } from "../db";
import { protectedProcedure, router } from "../_core/trpc";
export const auditRouter = router({
  list: protectedProcedure.input(z.object({
    userId: z.number().int().positive().optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
  })).query(async ({ ctx, input }) => {
    if (ctx.user.loginId !== "adm.master") throw new TRPCError({ code: "FORBIDDEN", message: "Somente o administrador master pode visualizar a auditoria." });
    return listAuditLogs(200, input);
  }),
});
