import { EmptyState, QueryError } from "@/components/MetricCard";
import { PageIntro } from "@/components/PageIntro";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { CalendarClock, CircleAlert, HandCoins, ReceiptText } from "lucide-react";

const statusLabels: Record<string, string> = {
  novo: "Novo",
  confirmado: "Confirmado",
  separando: "Separando",
  pronto: "Pronto",
  Pendente: "Pendente",
};

function formatDate(value: Date | string | null) {
  if (!value) return "Sem vencimento";
  return new Date(value).toLocaleDateString("pt-BR");
}

function isOverdue(value: Date | string | null) {
  return Boolean(value && new Date(value).getTime() < Date.now());
}

export default function Receivables() {
  const receivables = trpc.receivables.list.useQuery();
  const data = receivables.data;
  const items = data?.items ?? [];

  if (receivables.isError) return <div className="enter-soft"><PageIntro eyebrow="FINANCEIRO" title="A Receber" description="Acompanhe os valores pendentes de clientes e pedidos em aberto." /><QueryError description="Não foi possível carregar as contas a receber. Tente novamente." onRetry={() => receivables.refetch()} /></div>;

  return <div className="enter-soft space-y-7"><PageIntro eyebrow="FINANCEIRO" title="A Receber" description="Acompanhe os valores pendentes de clientes e pedidos em aberto." /><div className="grid gap-4 sm:grid-cols-3"><Card className="card-soft rounded-2xl border-[#f0e1e5] bg-white p-5"><div className="flex items-start justify-between"><div><p className="text-xs font-semibold tracking-[0.14em] text-[#a17d89]">TOTAL PENDENTE</p><p className="mt-3 font-display text-3xl font-semibold text-[#65364a]">{formatCurrency(data?.totals.pending ?? 0)}</p></div><div className="rounded-xl bg-[#fff0f4] p-2.5 text-[#b65378]"><HandCoins className="h-5 w-5" /></div></div><p className="mt-3 text-xs text-[#9a7884]">{data?.totals.count ?? 0} título(s) em aberto</p></Card><Card className="card-soft rounded-2xl border-[#f0e1e5] bg-white p-5"><div className="flex items-start justify-between"><div><p className="text-xs font-semibold tracking-[0.14em] text-[#a17d89]">EM ATRASO</p><p className="mt-3 font-display text-3xl font-semibold text-[#b43c61]">{formatCurrency(data?.totals.overdue ?? 0)}</p></div><div className="rounded-xl bg-[#fff0f3] p-2.5 text-[#b43c61]"><CircleAlert className="h-5 w-5" /></div></div><p className="mt-3 text-xs text-[#9a7884]">Com vencimento anterior a hoje</p></Card><Card className="card-soft rounded-2xl border-[#f0e1e5] bg-white p-5"><div className="flex items-start justify-between"><div><p className="text-xs font-semibold tracking-[0.14em] text-[#a17d89]">ORIGENS</p><p className="mt-3 font-display text-3xl font-semibold text-[#65364a]">{items.filter(item => item.type === "Pedido").length} <span className="text-lg font-normal text-[#a17d89]">pedidos</span></p></div><div className="rounded-xl bg-[#f8edf0] p-2.5 text-[#9f4166]"><ReceiptText className="h-5 w-5" /></div></div><p className="mt-3 text-xs text-[#9a7884]">Inclui vendas por boleto</p></Card></div><section className="card-soft overflow-hidden rounded-2xl border border-[#f0e4e7] bg-white"><div className="flex flex-col gap-2 border-b border-[#f4ebed] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-display text-2xl font-semibold text-[#65364a]">Títulos em aberto</h2><p className="mt-1 text-xs text-[#a17d89]">Pedidos não entregues e vendas finalizadas com pagamento por boleto.</p></div><div className="rounded-xl bg-[#fff0f4] p-2 text-[#b65378]"><CalendarClock className="h-5 w-5" /></div></div>{receivables.isLoading ? <div className="p-8 text-sm text-muted-foreground">Carregando valores a receber...</div> : items.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead className="bg-[#fffafb] text-[10px] tracking-[0.14em] text-[#9f7b87]"><tr><th className="px-5 py-3 font-bold">DOCUMENTO</th><th className="px-4 py-3 font-bold">CLIENTE</th><th className="px-4 py-3 font-bold">VENDEDOR</th><th className="px-4 py-3 font-bold">VENCIMENTO</th><th className="px-4 py-3 font-bold">STATUS</th><th className="px-5 py-3 text-right font-bold">VALOR</th></tr></thead><tbody className="divide-y divide-[#f5edef]">{items.map(item => { const overdue = isOverdue(item.dueAt); return <tr key={`${item.type}-${item.id}`} className="hover:bg-[#fffafb]"><td className="px-5 py-4"><p className="text-sm font-semibold text-[#633548]">{item.number}</p><p className="mt-1 text-xs text-[#a17d89]">{item.type}</p></td><td className="px-4 py-4 text-sm text-[#795664]">{item.customerName || "Cliente não informado"}</td><td className="px-4 py-4 text-sm text-[#795664]">{item.sellerName || "—"}</td><td className={`px-4 py-4 text-sm ${overdue ? "font-semibold text-[#b43c61]" : "text-[#795664]"}`}>{item.dueAt ? <span className="inline-flex items-center gap-1.5">{overdue ? <CircleAlert className="h-3.5 w-3.5" /> : <CalendarClock className="h-3.5 w-3.5" />}{formatDate(item.dueAt)}</span> : formatDate(item.dueAt)}</td><td className="px-4 py-4"><Badge className={`border-0 ${overdue ? "bg-[#fff0f3] text-[#b43c61]" : "bg-[#fff0d9] text-[#a56b27]"}`}>{overdue ? "Em atraso" : statusLabels[item.status] ?? item.status}</Badge></td><td className="px-5 py-4 text-right text-sm font-bold text-[#794658]">{formatCurrency(item.total)}</td></tr>; })}</tbody></table></div> : <div className="p-5"><EmptyState title="Nada a receber por enquanto" description="Quando houver pedidos em aberto ou vendas por boleto, eles aparecerão nesta lista." /></div>}</section></div>;
}
