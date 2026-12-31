import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getPasswordRequirements, isPasswordValid } from "@/lib/password-requirements";
import { menuItems } from "./dashboardMenu";
import { trpc } from "@/lib/trpc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { useIsMobile } from "@/hooks/useMobile";
import {
  CheckCircle2,
  LogOut,
  LockKeyhole,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { DashboardLayoutSkeleton } from "./DashboardLayoutSkeleton";

const logoUrl = "/logo-bia-beauty.png";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { loading, user, logout } = useAuth();

  if (loading) return <DashboardLayoutSkeleton />;

  if (!user) return <LocalLogin />;
  if (user.mustChangePassword) return <FirstAccessPassword userName={user.name || "Usuário"} logout={logout} />;

  return (
    <SidebarProvider>
      <DashboardShell>{children}</DashboardShell>
    </SidebarProvider>
  );
}

function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const isMobile = useIsMobile();
  const isAdmin = user?.role === "admin";
  const isMaster = user?.loginId === "adm.master";
  const visibleItems = menuItems.filter(item => !item.masterOnly || isMaster);
  const activeItem = visibleItems.find(item => item.path === location) ?? visibleItems[0];
  const userInitial = user?.name?.charAt(0).toUpperCase() || "B";

  return (
    <>
      <Sidebar collapsible="icon" className="border-r border-[#eedfe3] bg-[#fffdfd]">
        <SidebarHeader className="h-24 justify-center px-3">
          <button onClick={() => setLocation("/")} className="group flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#b65378]">
            <span className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl bg-[#fff6f8] p-1.5 shadow-sm group-data-[collapsible=icon]:h-9 group-data-[collapsible=icon]:w-9"><img src={logoUrl} alt="Bia Beauty" className="h-full w-full object-contain" /></span>
            <div className="min-w-0 group-data-[collapsible=icon]:hidden"><p className="font-display text-2xl font-bold leading-none text-[#702c4b]">Bia Beauty</p><p className="mt-1 text-[10px] font-semibold tracking-[0.18em] text-[#b65378]">GESTÃO</p></div>
          </button>
        </SidebarHeader>
        <SidebarContent className="px-3 py-3">
          <p className="px-3 pb-2 text-[10px] font-bold tracking-[0.16em] text-[#a5828e] group-data-[collapsible=icon]:hidden">OPERAÇÃO</p>
          <SidebarMenu className="gap-1">
            {visibleItems.map(item => {
                  const isActive = item.path === location;
                  const isLocked = item.adminOnly && !isAdmin;
                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton isActive={isActive} onClick={() => isLocked ? toast.info("Esta aba é exclusiva do Administrador.") : setLocation(item.path)} tooltip={isLocked ? `${item.label} — acesso do Administrador` : item.label} className={`h-11 rounded-xl px-3 text-[13px] font-medium text-[#74535f] transition-all hover:bg-[#fbeff2] hover:text-[#9f4166] data-[active=true]:bg-[#f7dfe6] data-[active=true]:font-semibold data-[active=true]:text-[#9f4166] ${isLocked ? "cursor-not-allowed opacity-55" : ""}`}>
                        <item.icon className="h-[17px] w-[17px]" /><span>{item.label}</span>{isLocked ? <LockKeyhole className="ml-auto h-3.5 w-3.5" /> : null}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
            })}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter className="p-3">
          <div className="rounded-2xl bg-[#fff4f6] p-2 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left outline-none transition-colors hover:bg-white/70 focus-visible:ring-2 focus-visible:ring-[#b65378] group-data-[collapsible=icon]:justify-center">
                  <Avatar className="h-9 w-9 border border-[#e9cbd4] bg-[#f7dfe6]"><AvatarFallback className="bg-[#f7dfe6] text-xs font-bold text-[#9f4166]">{userInitial}</AvatarFallback></Avatar>
                  <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden"><p className="truncate text-xs font-semibold text-[#643648]">{user?.name || "Usuário"}</p><p className="mt-0.5 text-[10px] text-[#95727f]">{isAdmin ? "Administrador" : "Vendedor"}</p></div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56 rounded-xl border-[#ead7dc] p-1.5">
                <DropdownMenuLabel className="text-xs font-medium text-[#79535f]">Acessando como {isAdmin ? "Administrador" : "Vendedor"}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="cursor-pointer rounded-lg text-[#a4365b] focus:bg-[#fff0f3] focus:text-[#a4365b]"><LogOut className="mr-2 h-4 w-4" />Sair do sistema</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-h-screen bg-[#fffafb]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-[#f0e5e8] bg-[#fffafb]/90 px-5 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3"><SidebarTrigger className="h-9 w-9 rounded-xl text-[#895668] hover:bg-[#f8e8ed]" /><div><p className="text-sm font-semibold text-[#5f3344]">{activeItem?.label}</p><p className="hidden text-xs text-[#a17c88] sm:block">Bia Beauty Cosméticos</p></div></div>
          <div className="flex items-center gap-2 rounded-full bg-[#fff1f4] px-3 py-1.5 text-xs font-semibold text-[#9f4166]"><ShoppingBag className="h-3.5 w-3.5" /><span className="hidden sm:inline">{isAdmin ? "Visão administrativa" : "Área do vendedor"}</span><span className="sm:hidden">Bia</span></div>
        </header>
        <main className="min-h-[calc(100vh-72px)] p-5 sm:p-8">{children}</main>
        {isMobile ? null : null}
      </SidebarInset>
    </>
  );
}

function LocalLogin() {
  const utils = trpc.useUtils();
  const [form, setForm] = useState({ loginId: "", password: "" });
  const login = trpc.auth.login.useMutation({
    onSuccess: async result => {
      await utils.auth.me.invalidate();
      toast.success(result.mustChangePassword ? "Primeiro acesso: crie sua nova senha." : "Acesso realizado.");
    },
    onError: error => toast.error(error.message),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.mutate(form);
  }

  return <div className="min-h-screen bg-[#fffafb] p-3 sm:p-6"><div className="grid min-h-[calc(100vh-1.5rem)] overflow-hidden rounded-[2rem] border border-[#eddde1] bg-white shadow-[0_25px_80px_rgba(115,54,77,0.10)] lg:grid-cols-[1.1fr_0.9fr]"><aside className="relative hidden overflow-hidden bg-[#b65378] p-12 text-[#fff8fa] lg:flex lg:flex-col lg:justify-between"><div className="absolute -right-20 -top-16 h-64 w-64 rounded-full border border-white/20" /><div className="absolute -bottom-28 -left-24 h-80 w-80 rounded-full border-[26px] border-[#e7a2b6]/40" /><div className="relative"><div className="flex h-24 w-64 items-center justify-start rounded-2xl bg-white/90 px-4 py-3 shadow-sm"><img src={logoUrl} alt="Bia Beauty Cosméticos" className="h-full w-full object-contain object-left" /></div><p className="mt-20 max-w-md font-display text-5xl leading-[0.95] text-balance">Sua beleza também merece uma gestão especial.</p><p className="mt-6 max-w-sm text-sm leading-6 text-white/75">Vendas, produtos, pedidos e estoque reunidos em uma experiência pensada para a sua loja.</p></div><div className="relative flex items-center gap-3 text-sm text-white/75"><Sparkles className="h-4 w-4" /> Gestão Bia Beauty</div></aside><main className="flex items-center justify-center p-7 sm:p-12"><div className="w-full max-w-sm"><div className="mb-10 flex h-24 w-56 items-center justify-start rounded-2xl bg-[#fff6f8] px-4 py-3 lg:hidden"><img src={logoUrl} alt="Bia Beauty Cosméticos" className="h-full w-full object-contain object-left" /></div><p className="text-xs font-semibold tracking-[0.2em] text-[#b65378]">BEM-VINDA</p><h1 className="mt-3 font-display text-5xl font-semibold leading-none text-[#55273a]">Acesse a gestão da sua loja</h1><p className="mt-5 text-sm leading-6 text-[#7f6270]">Entre com seu usuário e senha para acompanhar a operação da Bia Beauty.</p><form onSubmit={submit} className="mt-8 space-y-4"><div className="space-y-2"><Label htmlFor="login-id">Usuário</Label><Input id="login-id" autoComplete="username" required value={form.loginId} onChange={event => setForm({ ...form, loginId: event.target.value })} placeholder="Ex.: adm.master" className="h-12 rounded-xl" /></div><div className="space-y-2"><Label htmlFor="login-password">Senha</Label><Input id="login-password" type="password" autoComplete="current-password" required value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} placeholder="Digite sua senha" className="h-12 rounded-xl" /></div><Button type="submit" disabled={login.isPending} className="h-12 w-full rounded-xl bg-[#b65378] text-sm font-semibold hover:bg-[#9f4166] active:scale-[0.97]">{login.isPending ? "Entrando..." : "Entrar no sistema"}</Button></form><p className="mt-5 text-center text-xs text-[#9a7a87]">Acesso protegido para Administradores e Vendedores.</p></div></main></div></div>;
}

function FirstAccessPassword({ userName, logout }: { userName: string; logout: () => Promise<void> }) {
  const utils = trpc.useUtils();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirmation: "" });
  const changePassword = trpc.auth.changePassword.useMutation({
    onSuccess: async () => { await utils.auth.me.invalidate(); toast.success("Senha atualizada com sucesso."); },
    onError: error => toast.error(error.message),
  });

  const passwordRequirements = getPasswordRequirements(form.newPassword);
  const passwordIsValid = isPasswordValid(form.newPassword);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!passwordIsValid) { toast.error("A nova senha ainda não atende a todos os requisitos."); return; }
    if (form.newPassword !== form.confirmation) { toast.error("A confirmação da senha não confere."); return; }
    changePassword.mutate({ currentPassword: form.currentPassword, newPassword: form.newPassword });
  }

  return <div className="flex min-h-screen items-center justify-center bg-[#fffafb] p-5"><div className="w-full max-w-md rounded-[2rem] border border-[#eddde1] bg-white p-7 shadow-[0_25px_80px_rgba(115,54,77,0.10)] sm:p-10"><div className="mb-8 flex items-center gap-3"><span className="flex h-14 w-16 shrink-0 items-center justify-center rounded-xl bg-[#fff6f8] p-2"><img src={logoUrl} alt="Bia Beauty Cosméticos" className="h-full w-full object-contain" /></span><div><p className="font-display text-2xl font-bold text-[#702c4b]">Bia Beauty</p><p className="text-[10px] font-semibold tracking-[0.18em] text-[#b65378]">PRIMEIRO ACESSO</p></div></div><p className="text-xs font-semibold tracking-[0.18em] text-[#b65378]">OLÁ, {userName.toUpperCase()}</p><h1 className="mt-3 font-display text-4xl leading-tight text-[#55273a]">Crie sua nova senha</h1><p className="mt-4 text-sm leading-6 text-[#7f6270]">Por segurança, troque a senha provisória antes de acessar a gestão.</p><form onSubmit={submit} className="mt-7 space-y-4"><div className="space-y-2"><Label htmlFor="current-password">Senha provisória</Label><Input id="current-password" type="password" autoComplete="current-password" required value={form.currentPassword} onChange={event => setForm({ ...form, currentPassword: event.target.value })} placeholder="senha123@" className="h-11 rounded-xl" /></div><div className="space-y-2"><Label htmlFor="new-password">Nova senha</Label><Input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={form.newPassword} onChange={event => setForm({ ...form, newPassword: event.target.value })} placeholder="Mínimo de 8 caracteres" className="h-11 rounded-xl" /></div><div className="space-y-2"><Label htmlFor="confirm-password">Confirmar nova senha</Label><Input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} value={form.confirmation} onChange={event => setForm({ ...form, confirmation: event.target.value })} placeholder="Repita a nova senha" className="h-11 rounded-xl" /></div><div className="grid gap-1.5 rounded-xl bg-[#fff8fa] p-3 text-xs" aria-live="polite">{passwordRequirements.map(requirement => <div key={requirement.label} className={`flex items-center gap-2 ${requirement.valid ? "text-[#397b5b]" : "text-[#987583]"}`}><CheckCircle2 className="h-3.5 w-3.5" />{requirement.label}</div>)}</div><Button type="submit" disabled={changePassword.isPending} className="h-11 w-full rounded-xl bg-[#b65378] hover:bg-[#9f4166]">{changePassword.isPending ? "Atualizando..." : "Salvar nova senha"}</Button></form><Button type="button" variant="ghost" onClick={() => void logout()} className="mt-3 h-10 w-full rounded-xl text-xs text-[#9f4166] hover:bg-[#fff1f4]">Sair</Button></div></div>;
}
