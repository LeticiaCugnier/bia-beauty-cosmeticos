import { useAuth } from "@/_core/hooks/useAuth";
import { EmptyState, QueryError } from "@/components/MetricCard";
import { PageIntro } from "@/components/PageIntro";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/lib/format";
import { filterUsers } from "@/lib/user-filters";
import type { UserRoleFilter, UserStatusFilter } from "@/lib/user-filters";
import { showPasswordResetSuccessToast } from "@/lib/password-reset-toast";
import { trpc } from "@/lib/trpc";
import { Check, KeyRound, Power, PowerOff, ShieldCheck, Trash2, UserCog, UserPlus, UsersRound } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

const initialForm = { loginId: "", name: "", email: "" };

export default function Users() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const utils = trpc.useUtils();
  const users = trpc.team.users.useQuery(undefined, { enabled: isAdmin });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [roleFilter, setRoleFilter] = useState<UserRoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>("all");
  const createAdmin = trpc.team.createAdmin.useMutation({
    onSuccess: result => {
      void utils.team.users.invalidate();
      setDialogOpen(false);
      setForm(initialForm);
      toast.success(`Administrador criado. Senha provisória: ${result.temporaryPassword}`);
    },
    onError: error => toast.error(error.message),
  });
  const resetPassword = trpc.team.resetPassword.useMutation({
    onSuccess: result => {
      void utils.team.users.invalidate();
      showPasswordResetSuccessToast(result.temporaryPassword);
    },
    onError: error => toast.error(error.message),
  });
  const deleteUser = trpc.team.deleteUser.useMutation({
    onSuccess: result => {
      void utils.team.users.invalidate();
      toast.success(`${result.deletedUser} foi excluído da equipe.`);
    },
    onError: error => toast.error(error.message),
  });
  const updateActive = trpc.team.updateActive.useMutation({
    onSuccess: () => {
      void utils.team.users.invalidate();
      toast.success("Status do usuário atualizado.");
    },
    onError: error => toast.error(error.message),
  });
  const updateRole = trpc.team.updateRole.useMutation({
    onSuccess: () => {
      void utils.team.users.invalidate();
      void utils.auth.me.invalidate();
      toast.success("Permissão atualizada.");
    },
    onError: error => toast.error(error.message),
  });
  const adminsCount = useMemo(() => users.data?.filter(item => item.role === "admin" && item.active).length ?? 0, [users.data]);
  const firstAccessCount = useMemo(() => users.data?.filter(item => item.mustChangePassword).length ?? 0, [users.data]);
  const filteredUsers = useMemo(() => filterUsers(users.data ?? [], roleFilter, statusFilter), [roleFilter, statusFilter, users.data]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    createAdmin.mutate({ loginId: form.loginId, name: form.name, email: form.email || null });
  }

  function handleResetPassword(userId: number, userName: string | null) {
    if (!window.confirm(`Redefinir a senha de ${userName || "este usuário"}? A senha atual será invalidada e uma senha provisória será exigida no próximo acesso.`)) return;
    resetPassword.mutate({ id: userId });
  }

  function handleDeleteUser(userId: number, userName: string | null, loginId: string | null) {
    if (!window.confirm(`Excluir definitivamente ${userName || loginId || "este usuário"}? Essa ação não poderá ser desfeita. Usuários com histórico de vendas, pedidos ou estoque devem ser apenas desativados.`)) return;
    deleteUser.mutate({ id: userId });
  }

  if (!isAdmin) {
    return <div className="enter-soft"><PageIntro eyebrow="ADMINISTRAÇÃO" title="Usuários e permissões" description="Esta área é exclusiva para administradores." /><div className="rounded-2xl border border-[#f0d5dc] bg-white p-8 text-center"><ShieldCheck className="mx-auto h-8 w-8 text-[#b65378]" /><h2 className="mt-4 font-display text-2xl text-[#65364a]">Acesso restrito</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#92717d]">Somente administradores podem consultar a equipe ou alterar permissões de acesso.</p></div></div>;
  }

  if (users.isError) {
    return <div className="enter-soft"><PageIntro eyebrow="ADMINISTRAÇÃO" title="Usuários e permissões" description="Gerencie quem pode acessar a operação da Bia Beauty." /><QueryError description="Não foi possível carregar os usuários agora. Tente novamente." onRetry={() => void users.refetch()} /></div>;
  }

  return <div className="enter-soft">
    <PageIntro eyebrow="ADMINISTRAÇÃO" title="Usuários e permissões" description="Adicione administradores e defina o nível de acesso de cada pessoa da equipe." action={<Dialog open={dialogOpen} onOpenChange={setDialogOpen}><DialogTrigger asChild><Button className="h-10 rounded-xl bg-[#b65378] text-xs font-bold hover:bg-[#9f4166]"><UserPlus className="mr-2 h-4 w-4" />Novo administrador</Button></DialogTrigger><DialogContent className="rounded-2xl border-[#ead7dc] sm:max-w-md"><DialogHeader><DialogTitle className="font-display text-3xl text-[#623448]">Adicionar administrador</DialogTitle><DialogDescription>O novo usuário receberá a senha provisória e deverá trocá-la no primeiro acesso.</DialogDescription></DialogHeader><form onSubmit={submit} className="space-y-4 pt-2"><div className="space-y-2"><Label htmlFor="new-user-name">Nome completo</Label><Input id="new-user-name" required minLength={2} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} placeholder="Ex.: Ana Souza" className="h-11 rounded-xl" /></div><div className="space-y-2"><Label htmlFor="new-user-login">ID de acesso</Label><Input id="new-user-login" required minLength={3} pattern="[a-z0-9._-]+" value={form.loginId} onChange={event => setForm({ ...form, loginId: event.target.value.toLowerCase() })} placeholder="Ex.: ana.souza" className="h-11 rounded-xl" /><p className="text-[11px] leading-5 text-[#a17d89]">Use letras minúsculas, números, ponto, hífen ou sublinhado.</p></div><div className="space-y-2"><Label htmlFor="new-user-email">E-mail <span className="font-normal text-muted-foreground">(opcional)</span></Label><Input id="new-user-email" type="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} placeholder="ana@exemplo.com" className="h-11 rounded-xl" /></div><div className="rounded-xl bg-[#fff1f4] p-3 text-xs leading-5 text-[#8f5c6d]"><div className="flex items-center gap-2 font-semibold text-[#9f4166]"><KeyRound className="h-4 w-4" />Senha provisória: senha123@</div><p className="mt-1">Compartilhe essa senha com segurança. A troca será obrigatória no primeiro acesso.</p></div><Button type="submit" disabled={createAdmin.isPending} className="h-11 w-full rounded-xl bg-[#b65378] hover:bg-[#9f4166]">{createAdmin.isPending ? "Criando..." : "Criar administrador"}</Button></form></DialogContent></Dialog>} />
    <div className="grid gap-4 sm:grid-cols-3"><div className="rounded-2xl border border-[#f0e4e7] bg-white p-5"><div className="flex items-center justify-between"><p className="text-[10px] font-bold tracking-[0.16em] text-[#a17d89]">USUÁRIOS</p><UsersRound className="h-5 w-5 text-[#b65378]" /></div><p className="mt-3 font-display text-3xl font-bold text-[#65364a]">{users.isLoading ? "—" : users.data?.length ?? 0}</p><p className="mt-1 text-xs text-[#9c7885]">Pessoas cadastradas na equipe</p></div><div className="rounded-2xl border border-[#f0e4e7] bg-white p-5"><div className="flex items-center justify-between"><p className="text-[10px] font-bold tracking-[0.16em] text-[#a17d89]">ADMINISTRADORES ATIVOS</p><ShieldCheck className="h-5 w-5 text-[#b65378]" /></div><p className="mt-3 font-display text-3xl font-bold text-[#65364a]">{users.isLoading ? "—" : adminsCount}</p><p className="mt-1 text-xs text-[#9c7885]">Podem gerenciar permissões</p></div><div className="rounded-2xl border border-[#f0e4e7] bg-white p-5"><div className="flex items-center justify-between"><p className="text-[10px] font-bold tracking-[0.16em] text-[#a17d89]">PRIMEIRO ACESSO</p><KeyRound className="h-5 w-5 text-[#b65378]" /></div><p className="mt-3 font-display text-3xl font-bold text-[#65364a]">{users.isLoading ? "—" : firstAccessCount}</p><p className="mt-1 text-xs text-[#9c7885]">Aguardando troca de senha</p></div></div>
    <section className="card-soft overflow-hidden rounded-2xl border border-[#f0e4e7] bg-white"><div className="flex flex-col items-start gap-3 border-b border-[#f4ebed] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-display text-2xl font-semibold text-[#65364a]">Equipe cadastrada</h2><p className="mt-1 text-xs text-[#a17d89]">O perfil define quais áreas cada pessoa pode administrar.</p></div><div className="flex w-full items-center gap-2 sm:w-auto"><select aria-label="Filtrar por perfil" value={roleFilter} onChange={event => setRoleFilter(event.target.value as UserRoleFilter)} className="h-9 min-w-0 flex-1 rounded-lg border border-[#ead7dc] bg-white px-2.5 text-xs font-semibold text-[#794658] outline-none focus:border-[#b65378] focus:ring-2 focus:ring-[#f4dce4] sm:flex-none"><option value="all">Todos os perfis</option><option value="admin">Administradores</option><option value="user">Vendedores</option></select><select aria-label="Filtrar por status" value={statusFilter} onChange={event => setStatusFilter(event.target.value as UserStatusFilter)} className="h-9 min-w-0 flex-1 rounded-lg border border-[#ead7dc] bg-white px-2.5 text-xs font-semibold text-[#794658] outline-none focus:border-[#b65378] focus:ring-2 focus:ring-[#f4dce4] sm:flex-none"><option value="all">Todos os status</option><option value="active">Ativos</option><option value="inactive">Inativos</option></select><UserCog className="hidden h-5 w-5 text-[#b65378] sm:block" /></div></div>{users.isLoading ? <div className="p-8 text-sm text-muted-foreground">Carregando usuários...</div> : users.data?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[1080px] text-left"><thead className="bg-[#fffafb] text-[10px] tracking-[0.14em] text-[#9f7b87]"><tr><th className="px-5 py-3 font-bold">USUÁRIO</th><th className="px-4 py-3 font-bold">PERFIL E PERMISSÕES</th><th className="px-4 py-3 font-bold">STATUS</th><th className="px-4 py-3 font-bold">ÚLTIMO ACESSO</th><th className="px-5 py-3 text-right font-bold">AÇÕES</th></tr></thead><tbody className="divide-y divide-[#f5edef]">{filteredUsers.map(item => { const isCurrentUser = item.id === user.id; return <tr key={item.id} className="hover:bg-[#fffafb]"><td className="px-5 py-4"><p className="text-sm font-semibold text-[#633548]">{item.name || "Sem nome"}{isCurrentUser ? <span className="ml-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[#b65378]">Você</span> : null}</p><p className="mt-1 text-xs text-[#a17d89]">{item.loginId}{item.email ? ` · ${item.email}` : ""}</p></td><td className="px-4 py-4"><select aria-label={`Perfil de ${item.name || item.loginId}`} value={item.role} disabled={isCurrentUser || updateRole.isPending} onChange={event => updateRole.mutate({ id: item.id, role: event.target.value as "admin" | "user" })} className="h-9 rounded-lg border border-[#ead7dc] bg-white px-2.5 text-xs font-semibold text-[#794658] outline-none focus:border-[#b65378] focus:ring-2 focus:ring-[#f4dce4] disabled:cursor-not-allowed disabled:bg-[#fffafb] disabled:opacity-75"><option value="admin">Administrador</option><option value="user">Vendedor</option></select><p className="mt-1 text-[11px] text-[#a17d89]">{item.role === "admin" ? "Acesso às configurações e dados da equipe." : "Acesso à operação de vendas e pedidos."}</p></td><td className="px-4 py-4"><div className="flex flex-wrap gap-1.5">{item.active ? <Badge className="border-0 bg-[#e8f5ee] text-[#397b5b]"><Check className="mr-1 h-3 w-3" />Ativo</Badge> : <Badge className="border-0 bg-[#f3edef] text-[#8b6f78]">Inativo</Badge>}{item.mustChangePassword ? <Badge className="border-0 bg-[#fff0d9] text-[#a56b27]">Troca pendente</Badge> : null}</div></td><td className="px-4 py-4 text-sm text-[#80606c]">{formatDate(item.lastSignedIn)}</td><td className="px-5 py-4 text-right"><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={isCurrentUser || resetPassword.isPending} onClick={() => handleResetPassword(item.id, item.name)} className="h-8 rounded-lg border-[#ead1d8] px-2.5 text-xs text-[#9f4166] hover:bg-[#fff3f6] disabled:cursor-not-allowed disabled:opacity-60"><KeyRound className="mr-1.5 h-3.5 w-3.5" />Redefinir</Button><Button type="button" variant="outline" disabled={isCurrentUser || updateActive.isPending} onClick={() => updateActive.mutate({ id: item.id, active: !item.active })} className="h-8 rounded-lg border-[#ead1d8] px-2.5 text-xs text-[#9f4166] hover:bg-[#fff3f6] disabled:cursor-not-allowed disabled:opacity-60">{item.active ? <><PowerOff className="mr-1.5 h-3.5 w-3.5" />Desativar</> : <><Power className="mr-1.5 h-3.5 w-3.5" />Reativar</>}</Button><Button type="button" variant="outline" disabled={isCurrentUser || deleteUser.isPending} onClick={() => handleDeleteUser(item.id, item.name, item.loginId)} className="h-8 rounded-lg border-[#efd2da] px-2.5 text-xs text-[#a33d5e] hover:bg-[#fff0f3] disabled:cursor-not-allowed disabled:opacity-60"><Trash2 className="mr-1.5 h-3.5 w-3.5" />Excluir</Button></div></td></tr>; })}</tbody></table></div> : <div className="p-5"><EmptyState title={users.data?.length ? "Nenhum usuário encontrado" : "Nenhum usuário cadastrado"} description={users.data?.length ? "Ajuste os filtros de perfil ou status para visualizar outros usuários." : "Adicione o primeiro administrador para iniciar a gestão de acessos."} /></div>}</section>
    <div className="flex items-start gap-3 rounded-2xl border border-[#f0dfe4] bg-[#fff4f6] p-4 text-xs leading-5 text-[#8d6470]"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#b65378]" /><p><strong className="text-[#794658]">Proteção ativa:</strong> somente administradores acessam esta seção. O sistema impede remover o último administrador ativo, não permite excluir sua própria conta, bloqueia contas com histórico e revoga sessões após alterações.</p></div>
  </div>;
}
