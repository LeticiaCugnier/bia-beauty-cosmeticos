import { getDashboardData } from "../db";
import { protectedProcedure, router } from "../_core/trpc";

export const dashboardRouter = router({
  overview: protectedProcedure.query(async ({ ctx }) => {
    const dashboard = await getDashboardData(ctx.user.id, ctx.user.role === "admin");
    return dashboard ?? {
      salesToday: { count: 0, total: 0 },
      openOrders: 0,
      lowStockCount: 0,
      recentSales: [],
      lowStock: [],
      salesBySeller: [] as { sellerId: number; sellerName: string | null; totalSales: number; totalRevenue: number }[],
    };
  }),
});
