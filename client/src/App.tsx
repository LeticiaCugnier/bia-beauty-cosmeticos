import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch } from "wouter";
import DashboardLayout from "./components/DashboardLayout";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import CustomerOrders from "./pages/CustomerOrders";
import Home from "./pages/Home";
import Inventory from "./pages/Inventory";
import NotFound from "./pages/NotFound";
import Products from "./pages/Products";
import PurchaseOrders from "./pages/PurchaseOrders";
import Receivables from "./pages/Receivables";
import Sales from "./pages/Sales";
import Vitrine from "./pages/Vitrine";
import Users from "./pages/Users";
import Permissions from "./pages/Permissions";
import Audit from "./pages/Audit";

function ProtectedPage({ component: Component }: { component: React.ComponentType }) {
  return (
    <DashboardLayout>
      <Component />
    </DashboardLayout>
  );
}

function HomeRoute() {
  return (
    <DashboardLayout>
      <Home />
    </DashboardLayout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/vitrine" component={Vitrine} />
      <Route path="/" component={HomeRoute} />
      <Route path="/vendas" component={() => <ProtectedPage component={Sales} />} />
      <Route path="/a-receber" component={() => <ProtectedPage component={Receivables} />} />
      <Route path="/pedidos" component={() => <ProtectedPage component={CustomerOrders} />} />
      <Route path="/produtos" component={() => <ProtectedPage component={Products} />} />
      <Route path="/estoque" component={() => <ProtectedPage component={Inventory} />} />
      <Route path="/compras" component={() => <ProtectedPage component={PurchaseOrders} />} />
      <Route path="/usuarios" component={() => <ProtectedPage component={Users} />} />
      <Route path="/permissoes" component={() => <ProtectedPage component={Permissions} />} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster richColors position="top-right" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
            <Route path="/auditoria" component={Audit} />
