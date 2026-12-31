import { MetricCard, EmptyState, QueryError } from "@/components/MetricCard";
import { PageIntro } from "@/components/PageIntro";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { formatCurrency, formatDate } from "@/lib/format";
import { ArrowRight, ClipboardList, PackageSearch, ReceiptText, ShoppingBag, TriangleAlert } from "lucide-react";
import { useLocation } from "wouter";

export default function Home() {
  const { user } = useAuth();
  const [_, setLocation] = useLocation();
  const overview = trpc.dashboard.overview.useQuery();
  const data = overview.data;
  const firstName = user?.name?.split(" ")[0] || "Bia";
  const isAdmin = user?.role === "admin";

  if (overview.isError) return <div className="enter-soft"><PageIntro eyebrow="CENTRAL DE GESTÃO" title={`Olá, ${firstName}.`} description="Acompanhe os indicadores mais importantes da operação." /><QueryError description="Não foi possível buscar os indicadores agora. Verifique a conexão e tente novamente." onRetry={() => overview.refetch()} /></div>;

  return (
    <div className="enter-soft">
      <PageIntro eyebrow="CENTRAL DE GESTÃO" title={`Olá, ${firstName}.`} description={isAdmin ? "Acompanhe o ritmo da loja e mantenha cada detalhe da operação sob controle." : "Acompanhe suas vendas e os pedidos que estão sob sua responsabilidade."} action={<Button onClick={() => setLocation("/vendas")} className="h-10 rounded-xl bg-[#b65378] px-4 text-xs font-bold hover:bg-[#9f4166] active:scale-[0.97]"><ReceiptText className="mr-2 h-4 w-4" />Nova venda</Button>} />

      {overview.isLoading ? <div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-36 rounded-2xl" /><Skeleton className="h-36 rounded-2xl" /><Skeleton className="h-36 rounded-2xl" /></div> : <>
        <div className="grid gap-4 md:grid-cols-3">
          <MetricCard icon={ShoppingBag} label="Vendas de hoje" value={formatCurrency(data?.salesToday.total ?? 0)} detail={`${data?.salesToday.count ?? 0} venda(s) registrada(s) hoje`} tone="rose" />
          <MetricCard icon={ClipboardList} label="Pedidos em andamento" value={String(data?.openOrders ?? 0)} detail={isAdmin ? "Pedidos de clientes que aguardam conclusão" : "Pedidos atribuídos a você"} tone="plum" />
          <MetricCard icon={TriangleAlert} label="Estoque baixo" value={String(data?.lowStockCount ?? 0)} detail={isAdmin ? "Produtos que pedem atenção para reposição" : "Acompanhe com a administração"} tone="gold" />
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
          <section className="card-soft rounded-2xl border border-[#f0e4e7] bg-white">
            <div className="flex items-center justify-between border-b border-[#f4ebed] px-5 py-4"><div><h2 className="font-display text-2xl font-semibold text-[#65364a]">Vendas recentes</h2><p className="mt-0.5 text-xs text-[#a17d89]">Os últimos movimentos registrados.</p></div><Button variant="ghost" onClick={() => setLocation("/vendas")} className="h-8 rounded-lg px-2 text-xs font-semibold text-[#a43d61] hover:bg-[#fff1f4] hover:text-[#8e2d50]">Ver vendas <ArrowRight className="ml-1 h-3.5 w-3.5" /></Button></div>
            <div className="p-3">
              {data?.recentSales.length ? <div className="divide-y divide-[#f6eef0]">{data.recentSales.map(sale => <div key={sale.id} className="flex items-center justify-between gap-4 rounded-xl px-3 py-3 transition-colors hover:bg-[#fff9fa]"><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#65364a]">{sale.customerName || "Venda no balcão"}</p><p className="mt-1 text-xs text-[#a17d89]">{sale.number} · {formatDate(sale.createdAt)}</p></div><p className="shrink-0 text-sm font-bold text-[#9f4166]">{formatCurrency(sale.total)}</p></div>)}</div> : <EmptyState title="Ainda não há vendas" description="Quando uma venda for registrada, ela aparecerá aqui com o respectivo valor." />}
            </div>
          </section>
          <section className="overflow-hidden rounded-2xl border border-[#eccdd7] bg-[#fff3f6] p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#b65378]"><PackageSearch className="h-4.5 w-4.5" /></div>
            <h2 className="mt-5 font-display text-3xl font-semibold text-[#65364a]">Atenção ao estoque</h2>
            <p className="mt-2 text-sm leading-6 text-[#916979]">{isAdmin ? "Produtos próximos ou abaixo do estoque mínimo precisam de reposição." : "Confira com a administração os produtos que precisam de reposição."}</p>
            <div className="mt-5 space-y-2">{data?.lowStock.length ? data.lowStock.map(product => <div key={product.id} className="flex items-center justify-between rounded-xl bg-white/85 px-3 py-2.5"><div className="min-w-0"><p className="truncate text-xs font-semibold text-[#67384b]">{product.name}</p><p className="mt-0.5 text-[11px] text-[#a17d89]">Mínimo: {product.minStock}</p></div><Badge className="border-0 bg-[#ffe1e7] text-[10px] font-bold text-[#a23b5f]">{product.stockQuantity} un.</Badge></div>) : <p className="rounded-xl bg-white/70 px-3 py-5 text-center text-xs leading-5 text-[#8d6775]">Tudo certo por aqui. Nenhum produto exige reposição agora.</p>}</div>
            {isAdmin ? <Button variant="outline" onClick={() => setLocation("/estoque")} className="mt-5 h-9 w-full rounded-xl border-[#dfb5c2] bg-white/65 text-xs font-bold text-[#9f4166] hover:bg-white hover:text-[#87304f]">Gerenciar estoque</Button> : null}
          </section>
        </div>
        {isAdmin && data?.salesBySeller?.length ? (
          <section className="card-soft mt-6 overflow-hidden rounded-2xl border border-[#f0e4e7] bg-white">
            <div className="border-b border-[#f4ebed] px-5 py-4">
              <h2 className="font-display text-2xl font-semibold text-[#65364a]">Vendas por vendedor</h2>
              <p className="mt-0.5 text-xs text-[#a17d89]">Desempenho de vendas finalizadas por vendedor.</p>
            </div>
            <div className="p-5">
              <div className="space-y-3">
                {data.salesBySeller.map(seller => {
                  const maxRevenue = data.salesBySeller[0]?.totalRevenue ?? 1;
                  const pct = maxRevenue > 0 ? Math.round((seller.totalRevenue / maxRevenue) * 100) : 0;
                  return (
                    <div key={seller.sellerId}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="font-semibold text-[#65364a]">{seller.sellerName ?? `Usuário ${seller.sellerId}`}</span>
                        <span className="text-xs text-[#a17d89]">{seller.totalSales} venda(s) · {formatCurrency(seller.totalRevenue)}</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f5edef]">
                        <div className="h-full rounded-full bg-[#b65378] transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}
      </>}
    </div>
  );
}
