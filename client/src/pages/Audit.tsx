import { EmptyState, QueryError } from "@/components/MetricCard";
import { PageIntro } from "@/components/PageIntro";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/_core/hooks/useAuth";
import { formatDate } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { History } from "lucide-react";
import { useState } from "react";

const actionLabels: Record<string, string> = {
  "sale.create": "Venda criada",
  "sale.update": "Venda editada",
  "sale.delete": "Venda excluída",
  "customerOrder.create": "Pedido criado",
  "customerOrder.update": "Pedido editado",
  "customerOrder.delete": "Pedido excluído",
  "customerOrder.updateStatus": "Status do pedido alterado",
  "purchaseOrder.create": "Compra criada",
  "purchaseOrder.update": "Compra editada",
  "purchaseOrder.delete": "Compra excluída",
  "purchaseOrder.restore": "Compra restaurada",
  "purchaseOrder.receive": "Compra recebida",
  "user.create": "Usuário criado",
  "user.update": "Usuário atualizado",
  "user.delete": "Usuário excluído",
  "user.resetPassword": "Senha redefinida",
  "product.create": "Produto criado",
  "product.update": "Produto editado",
  "product.delete": "Produto excluído",
  "product.import": "Importação de produtos",
  "inventory.adjust": "Ajuste de estoque",
};

const entityLabels: Record<string, string> = {
  sale: "Venda",
  customerOrder: "Pedido de cliente",
  purchaseOrder: "Pedido de compra",
  user: "Usuário",
  product: "Produto",
  inventory: "Estoque",
};

function actionLabel(action: string) {
  return actionLabels[action] ?? action;
}

function entityLabel(entityType: string) {
  return entityLabels[entityType] ?? entityType;
}

export default function Audit() {
  const { user } = useAuth();
  const isMaster = user?.loginId === "adm.master";
  const [filterUserId, setFilterUserId] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const logs = trpc.audit.list.useQuery({
    userId: filterUserId ? parseInt(filterUserId) : undefined,
    dateFrom: filterDateFrom || undefined,
    dateTo: filterDateTo || undefined,
  }, { enabled: isMaster });

  if (!isMaster) {
    return (
      <div className="enter-soft">
        <PageIntro eyebrow="SEGURANÇA" title="Auditoria" description="Histórico de ações realizadas no sistema." />
        <div className="rounded-2xl border border-[#f0d5dc] bg-white p-8 text-center text-sm text-[#a04463]">Acesso restrito ao administrador master.</div>
      </div>
    );
  }

  if (logs.isError) return (
    <div className="enter-soft">
      <PageIntro eyebrow="SEGURANÇA" title="Auditoria" description="Histórico de ações realizadas no sistema." />
      <QueryError description="Não foi possível carregar o histórico de auditoria." onRetry={() => logs.refetch()} />
    </div>
  );

  return (
    <div className="enter-soft">
      <PageIntro eyebrow="SEGURANÇA" title="Auditoria" description="Histórico de ações realizadas no sistema." />
      <section className="card-soft overflow-hidden rounded-2xl border border-[#f0e4e7] bg-white">
        <div className="flex items-center justify-between border-b border-[#f4ebed] px-5 py-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#65364a]">Histórico de ações</h2>
            <p className="mt-1 text-xs text-[#a17d89]">{logs.data?.length ?? 0} ações registradas.</p>
          </div>
          <History className="h-5 w-5 text-[#b65378]" />
        </div>
        <div className="border-b border-[#f4ebed] bg-[#fffafb] px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs">ID do usuário</Label>
              <Input type="number" placeholder="Filtrar por usuário" value={filterUserId} onChange={e => setFilterUserId(e.target.value)} className="h-9 rounded-xl bg-white text-sm" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Data inicial</Label>
              <Input type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} className="h-9 rounded-xl bg-white text-sm" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Data final</Label>
              <Input type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} className="h-9 rounded-xl bg-white text-sm" />
            </div>
          </div>
        </div>
        {logs.isLoading ? (
          <div className="p-8 text-sm text-muted-foreground">Carregando auditoria...</div>
        ) : logs.data?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left">
              <thead className="bg-[#fffafb] text-[10px] tracking-[0.14em] text-[#9f7b87]">
                <tr>
                  <th className="px-5 py-3">AÇÃO</th>
                  <th className="px-4 py-3">ENTIDADE</th>
                  <th className="px-4 py-3">USUÁRIO</th>
                  <th className="px-5 py-3">DATA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f5edef]">
                {logs.data.map(log => (
                  <tr key={log.id} className="hover:bg-[#fffafb]">
                    <td className="px-5 py-4">
                      <Badge className="border-0 bg-[#f0eaf8] text-[#6b4f8a]">{actionLabel(log.action)}</Badge>
                    </td>
                    <td className="px-4 py-4 text-sm text-[#795664]">{entityLabel(log.entityType)} #{log.entityId}</td>
                    <td className="px-4 py-4 text-sm text-[#66374a]">{log.userName ?? log.userLoginId ?? `Usuário ${log.userId}`}</td>
                    <td className="px-5 py-4 text-sm text-[#80606c]">{formatDate(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-5"><EmptyState title="Nenhuma ação registrada" description="As ações críticas do sistema aparecerão aqui." /></div>
        )}
      </section>
    </div>
  );
}
