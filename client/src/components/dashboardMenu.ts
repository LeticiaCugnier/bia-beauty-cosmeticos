import { Boxes, ClipboardList, HandCoins, History, LayoutDashboard, Lock, PackageSearch, ReceiptText, Store, Truck, UsersRound } from "lucide-react";

export const menuItems = [
  { icon: LayoutDashboard, label: "Visão geral", path: "/", adminOnly: false },
  { icon: ReceiptText, label: "Vendas", path: "/vendas", adminOnly: false },
  { icon: HandCoins, label: "A Receber", path: "/a-receber", adminOnly: false },
  { icon: ClipboardList, label: "Pedidos de clientes", path: "/pedidos", adminOnly: false },
  { icon: PackageSearch, label: "Produtos", path: "/produtos", adminOnly: true },
  { icon: Boxes, label: "Estoque", path: "/estoque", adminOnly: true },
  { icon: Truck, label: "Compras e fornecedores", path: "/compras", adminOnly: true },
  { icon: UsersRound, label: "Usuários e permissões", path: "/usuarios", adminOnly: true },
  { icon: Lock, label: "Permissões", path: "/permissoes", adminOnly: true, masterOnly: true },
  { icon: History, label: "Auditoria", path: "/auditoria", adminOnly: true },
  { icon: Store, label: "Vitrine pública", path: "/vitrine", adminOnly: false },
];
