export type ReceivableAmount = {
  total: number;
  dueAt: Date | string | null;
};

export function calculateReceivableTotals(items: ReceivableAmount[], now = Date.now()) {
  return {
    pending: items.reduce((sum, item) => sum + Number(item.total), 0),
    overdue: items.reduce((sum, item) => sum + (item.dueAt && new Date(item.dueAt).getTime() < now ? Number(item.total) : 0), 0),
    count: items.length,
  };
}
