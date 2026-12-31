import { EmptyState, QueryError } from "@/components/MetricCard";
import { PageIntro } from "@/components/PageIntro";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const PERMISSION_GROUPS = [
  {
    title: "Dashboard",
    permissions: [
      { key: "dashboard.visualizar", label: "Visualizar Dashboard" },
    ],
  },
  {
    title: "Produtos / Estoque",
    permissions: [
      { key: "produtos.visualizar", label: "Visualizar produtos" },
      { key: "produtos.criar", label: "Cadastrar produto" },
      { key: "produtos.editar", label: "Editar produto" },
      { key: "produtos.excluir", label: "Excluir produto" },
      { key: "produtos.importar", label: "Importar produtos por planilha" },
      { key: "estoque.alterar", label: "Alterar estoque" },
      { key: "custos.visualizar", label: "Visualizar custos/valores pagos" },
    ],
  },
  {
    title: "Vendas",
    permissions: [
      { key: "vendas.visualizar", label: "Visualizar vendas" },
      { key: "vendas.criar", label: "Registrar venda" },
      { key: "vendas.editar", label: "Editar venda" },
      { key: "vendas.excluir", label: "Excluir venda", masterOnly: true },
      { key: "vendas.cancelar", label: "Cancelar venda" },
    ],
  },
  {
    title: "Pedidos de clientes",
    permissions: [
      { key: "pedidos.visualizar", label: "Visualizar pedidos" },
      { key: "pedidos.criar", label: "Criar pedido" },
      { key: "pedidos.editar", label: "Editar pedido" },
      { key: "pedidos.alterar_status", label: "Alterar status do pedido" },
      { key: "pedidos.excluir", label: "Excluir pedido", masterOnly: true },
    ],
  },
  {
    title: "Vitrine",
    permissions: [
      { key: "vitrine.visualizar", label: "Visualizar vitrine" },
      { key: "vitrine.editar", label: "Editar vitrine" },
      { key: "vitrine.alterar_precos", label: "Alterar preços" },
      { key: "vitrine.editar_descricao", label: "Editar descrição dos produtos" },
      { key: "vitrine.gerenciar_produtos", label: "Gerenciar produtos exibidos" },
    ],
  },
  {
    title: "Usuários",
    permissions: [
      { key: "usuarios.visualizar", label: "Visualizar usuários" },
      { key: "usuarios.criar", label: "Criar usuário" },
      { key: "usuarios.editar", label: "Editar usuário" },
      { key: "usuarios.desabilitar", label: "Desabilitar usuário" },
      { key: "usuarios.alterar_permissoes", label: "Alterar permissões", masterOnly: true },
    ],
  },
  {
    title: "Administração",
    permissions: [
      { key: "configuracoes.acessar", label: "Acessar configurações" },
      { key: "permissoes.gerenciar", label: "Gerenciar permissões", masterOnly: true },
    ],
  },
];

export default function Permissions() {
  const { user } = useAuth();
  const isMaster = user?.loginId === "adm.master";
  const utils = trpc.useUtils();
  const [selectedUser, setSelectedUser] = useState<number | null>(null);
  const [localPermissions, setLocalPermissions] = useState<Record<string, boolean>>({});
  const data = trpc.permissions.list.useQuery(undefined, { enabled: isMaster });
  const saveAll = trpc.permissions.saveAll.useMutation({
    onSuccess: () => { utils.permissions.list.invalidate(); toast.success("Permissões atualizadas com sucesso."); },
    onError: error => toast.error(error.message),
  });

  if (!isMaster) return <div className="enter-soft"><PageIntro eyebrow="ACESSO RESTRITO" title="Permissões" description="O gerenciamento de permissões individuais é exclusivo do administrador master." /><EmptyState title="Acesso restrito" description="Somente o usuário adm.master pode gerenciar permissões individuais." /></div>;
  if (data.isError) return <div className="enter-soft"><PageIntro eyebrow="SEGURANÇA" title="Permissões" description="Controle granular de acesso por usuário." /><QueryError description="Não foi possível carregar as permissões." onRetry={() => data.refetch()} /></div>;

  const users = data.data?.users ?? [];
  const allPermissions = data.data?.permissions ?? [];
  const selected = users.find(u => u.id === selectedUser) ?? users[0];

  const isSelectedMaster = selected?.loginId === "adm.master";

  function getPermission(userId: number, permission: string) {
    const local = localPermissions[`${userId}:${permission}`];
    if (local !== undefined) return local;
    const found = allPermissions.find(p => p.userId === userId && p.permission === permission);
    return found ? found.granted : true;
  }

  function setPermission(userId: number, permission: string, granted: boolean) {
    setLocalPermissions(prev => ({ ...prev, [`${userId}:${permission}`]: granted }));
  }

  function selectAll(userId: number) {
    const updates: Record<string, boolean> = {};
    PERMISSION_GROUPS.forEach(group => {
      group.permissions.forEach(p => {
        if (!p.masterOnly || isSelectedMaster) updates[`${userId}:${p.key}`] = true;
      });
    });
    setLocalPermissions(prev => ({ ...prev, ...updates }));
  }

  function deselectAll(userId: number) {
    const updates: Record<string, boolean> = {};
    PERMISSION_GROUPS.forEach(group => {
      group.permissions.forEach(p => {
        if (!p.masterOnly || isSelectedMaster) updates[`${userId}:${p.key}`] = false;
      });
    });
    setLocalPermissions(prev => ({ ...prev, ...updates }));
  }

  function handleSave() {
    if (!selected) return;
    const permissions = PERMISSION_GROUPS.flatMap(group =>
      group.permissions.map(p => ({
        permission: p.key as import("../../../server/routers/permissions").PermissionKey,
        granted: getPermission(selected.id, p.key),
      }))
    );
    saveAll.mutate({ userId: selected.id, permissions });
  }

  return (
    <div className="enter-soft">
      <PageIntro eyebrow="SEGURANÇA" title="Permissões individuais" description="Controle o acesso de cada usuário às funcionalidades do sistema. Somente o administrador master pode alterar estas configurações." />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <section className="card-soft rounded-2xl border border-[#f0e4e7] bg-white p-4">
          <h2 className="font-display text-xl font-semibold text-[#65364a] mb-3">Equipe</h2>
          <div className="space-y-2">
            {users.map(u => (
              <button key={u.id} onClick={() => setSelectedUser(u.id)} className={`w-full rounded-xl p-3 text-left transition-colors ${selected?.id === u.id ? "bg-[#f8e5eb] border border-[#e5b8c6]" : "hover:bg-[#fffafb]"}`}>
                <p className="text-sm font-semibold text-[#65364a]">{u.name ?? u.loginId}</p>
                <p className="text-xs text-[#9e7986]">{u.loginId}</p>
                <Badge className={`mt-1 border-0 text-[10px] ${u.role === "admin" ? "bg-[#f8e5eb] text-[#9f4166]" : "bg-[#e7f1fb] text-[#336f9c]"}`}>{u.role === "admin" ? "Administrador" : "Vendedor"}</Badge>
              </button>
            ))}
          </div>
        </section>
        <section className="card-soft rounded-2xl border border-[#f0e4e7] bg-white p-5">
          <div className="flex items-center gap-3 mb-5">
            <ShieldCheck className="h-5 w-5 text-[#b65378]" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#65364a]">{selected?.name ?? selected?.loginId ?? "Selecione um usuário"}</h2>
              <p className="text-xs text-[#9e7986]">Marque ou desmarque cada permissão</p>
            </div>
          </div>
          {data.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Carregando permissões...</p> : (
            <>
              {selected && (
                <div className="mb-4 flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => selectAll(selected.id)} className="rounded-xl border-[#e4bdc9] text-xs text-[#a04162]">Marcar todas</Button>
                  <Button variant="outline" size="sm" onClick={() => deselectAll(selected.id)} className="rounded-xl border-[#e4bdc9] text-xs text-[#a04162]">Desmarcar todas</Button>
                </div>
              )}
              <div className="space-y-4">
                {PERMISSION_GROUPS.map(group => (
                  <div key={group.title}>
                    <p className="mb-2 text-xs font-bold tracking-[0.14em] text-[#9f7b87]">{group.title.toUpperCase()}</p>
                    <div className="space-y-2">
                      {group.permissions.map(p => (
                        <div key={p.key} className={`flex items-center justify-between rounded-xl border p-3 ${p.masterOnly && !isSelectedMaster ? "border-[#f0d5dc] bg-[#fff5f7] opacity-60" : "border-[#f0e4e7]"}`}>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-[#65364a]">{p.label}</p>
                            {p.masterOnly && <Lock className="h-3.5 w-3.5 text-[#b44b67]" />}
                          </div>
                          <Switch
                            checked={selected ? getPermission(selected.id, p.key) : true}
                            onCheckedChange={granted => {
                              if (!selected) return;
                              setPermission(selected.id, p.key, granted);
                            }}
                            disabled={saveAll.isPending || !selected || (p.masterOnly && !isSelectedMaster)}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {selected && (
                <Button onClick={handleSave} disabled={saveAll.isPending} className="mt-6 h-11 w-full rounded-xl bg-[#b65378] hover:bg-[#9f4166]">
                  {saveAll.isPending ? "Salvando..." : "Salvar permissões"}
                </Button>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
