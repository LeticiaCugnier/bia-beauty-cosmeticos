import { listReceivables } from "../db";
import { protectedProcedure, router } from "../_core/trpc";

export const receivablesRouter = router({
  list: protectedProcedure.query(({ ctx }) => listReceivables(ctx.user.id, ctx.user.role === "admin")),
});
