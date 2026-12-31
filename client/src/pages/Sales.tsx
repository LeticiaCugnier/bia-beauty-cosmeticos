import { EmptyState, QueryError } from "@/components/MetricCard";
import { PageIntro } from "@/components/PageIntro";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/_core/hooks/useAuth";
import { formatCurrency, formatDate, formatPaymentMethod } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { CircleMinus, Pencil, Plus, ReceiptText, ShoppingBag, Trash2 } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

type CartLine = { productId: number; quantity: number };
type SaleRow = { id: number; number: string; total: number; paymentMethod: string; createdAt: Date; customerName: string | null; sellerName: string | null };
type EditForm = { customerId: string; paymentMethod: string; discount: string; cart: CartLine[] };

const emptyEditForm: EditForm = { customerId: "", paymentMethod: "pix", discount: "0", cart: [] };

export default function Sales() {
  const { user } = useAuth();
  const isMaster = user?.loginId === "adm.master";
  const utils = trpc.useUtils();
  const products = trpc.catalog.products.list.useQuery();
  const customers = trpc.catalog.customers.list.useQuery();
  const sales = trpc.sales.list.useQuery();

  const [open, setOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"pix"|"dinheiro"|"cartao_credito"|"cartao_debito"|"boleto"|"transferencia"|"outro">("pix");
  const [discount, setDiscount] = useState("0");

  // Edit state
  const [editingSale, setEditingSale] = useState<SaleRow | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<EditForm>(emptyEditForm);
  const [editSelectedProduct, setEditSelectedProduct] = useState("");
  const [deletingSale, setDeletingSale] = useState<SaleRow | null>(null);

  const saleDetails = trpc.sales.getDetails.useQuery(
    { id: editingSale?.id ?? 0 },
    { enabled: !!editingSale }
  );

  const cartDetails = useMemo(() => cart.map(line => ({ ...line, product: products.data?.find(p => p.id === line.productId) })).filter(l => l.product), [cart, products.data]);
  const subtotal = cartDetails.reduce((s, l) => s + (l.product?.salePrice ?? 0) * l.quantity, 0);
  const discountCents = Math.round(Number(discount || 0) * 100);
  const total = Math.max(0, subtotal - discountCents);

  const editCartDetails = useMemo(() => editForm.cart.map(line => ({ ...line, product: products.data?.find(p => p.id === line.productId) })).filter(l => l.product), [editForm.cart, products.data]);
  const editSubtotal = editCartDetails.reduce((s, l) => s + (l.product?.salePrice ?? 0) * l.quantity, 0);
  const editDiscountCents = Math.round(Number(editForm.discount || 0) * 100);
  const editTotal = Math.max(0, editSubtotal - editDiscountCents);

  const createSale = trpc.sales.create.useMutation({
    onSuccess: data => { utils.sales.list.invalidate(); utils.catalog.products.list.invalidate(); setOpen(false); setCart([]); setCustomerId(""); setDiscount("0"); toast.success(`Venda ${data.number} registrada.`); },
    onError: error => toast.error(error.message),
  });

  const updateSale = trpc.sales.update.useMutation({
    onSuccess: () => { utils.sales.list.invalidate(); utils.catalog.products.list.invalidate(); setEditOpen(false); setEditingSale(null); toast.success("Venda atualizada com sucesso."); },
    onError: error => toast.error(error.message),
  });

  const deleteSale = trpc.sales.remove.useMutation({
    onSuccess: () => { utils.sales.list.invalidate(); utils.catalog.products.list.invalidate(); setDeletingSale(null); toast.success("Venda excluída. O estoque foi restaurado."); },
    onError: error => toast.error(error.message),
  });

  function addProduct() {
    const productId = Number(selectedProduct);
    if (!productId) return;
    setCart(current => { const found = current.find(l => l.productId === productId); return found ? current.map(l => l.productId === productId ? { ...l, quantity: l.quantity + 1 } : l) : [...current, { productId, quantity: 1 }]; });
    setSelectedProduct("");
  }

  function addEditProduct() {
    const productId = Number(editSelectedProduct);
    if (!productId) return;
    setEditForm(f => { const found = f.cart.find(l => l.productId === productId); return { ...f, cart: found ? f.cart.map(l => l.productId === productId ? { ...l, quantity: l.quantity + 1 } : l) : [...f.cart, { productId, quantity: 1 }] }; });
    setEditSelectedProduct("");
  }

  function openEdit(sale: SaleRow) {
    setEditingSale(sale);
    setEditOpen(true);
  }

  // Populate edit form when details load
  if (saleDetails.data && editOpen && editForm.cart.length === 0 && saleDetails.data.items.length > 0) {
    setEditForm({
      customerId: saleDetails.data.customer ? String(saleDetails.data.customer.id) : "",
      paymentMethod: saleDetails.data.sale.paymentMethod,
      discount: (saleDetails.data.sale.discount / 100).toFixed(2),
      cart: saleDetails.data.items.map(i => ({ productId: i.productId, quantity: i.quantity })),
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart.length) { toast.error("Adicione pelo menos um produto à venda."); return; }
    createSale.mutate({ customerId: customerId ? Number(customerId) : null, paymentMethod, discount: discountCents, items: cart });
  }

  function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingSale || !editForm.cart.length) { toast.error("Adicione pelo menos um produto."); return; }
    updateSale.mutate({
      id: editingSale.id,
      customerId: editForm.customerId ? Number(editForm.customerId) : null,
      paymentMethod: editForm.paymentMethod as typeof paymentMethod,
      discount: editDiscountCents,
      items: editForm.cart,
    });
  }

  if (products.isError || customers.isError || sales.isError) return <div className="enter-soft"><PageIntro eyebrow="FRENTE DE CAIXA" title="Vendas" description="Registre vendas e mantenha a baixa do estoque integrada." /><QueryError description="Não foi possível carregar os dados." onRetry={() => { products.refetch(); customers.refetch(); sales.refetch(); }} /></div>;

  return (
    <div className="enter-soft">
      <PageIntro eyebrow="FRENTE DE CAIXA" title="Vendas" description="Registre vendas e mantenha a baixa do estoque integrada a cada item vendido."
        action={<Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button className="h-10 rounded-xl bg-[#b65378] text-xs font-bold hover:bg-[#9f4166]"><ShoppingBag className="mr-2 h-4 w-4" />Registrar venda</Button></DialogTrigger><DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl border-[#ead7dc] sm:max-w-2xl"><DialogHeader><DialogTitle className="font-display text-3xl text-[#623448]">Nova venda</DialogTitle><DialogDescription>Os itens serão baixados automaticamente do estoque após a confirmação.</DialogDescription></DialogHeader><form onSubmit={submit} className="space-y-5 pt-2"><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Cliente</Label><select value={customerId} onChange={e => setCustomerId(e.target.value)} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="">Venda no balcão</option>{customers.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div><div className="space-y-2"><Label>Forma de pagamento</Label><select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as typeof paymentMethod)} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="pix">Pix</option><option value="dinheiro">Dinheiro</option><option value="cartao_credito">Cartão de crédito</option><option value="cartao_debito">Cartão de débito</option><option value="transferencia">Transferência</option><option value="outro">Outro</option></select></div></div><div className="rounded-2xl border border-[#f0dfe4] bg-[#fffafb] p-4"><Label>Adicionar produtos</Label><div className="mt-2 flex gap-2"><select value={selectedProduct} onChange={e => setSelectedProduct(e.target.value)} className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-white px-3 text-sm"><option value="">Selecione do catálogo</option>{products.data?.filter(p => p.active && p.stockQuantity > 0).map(p => <option key={p.id} value={p.id}>{p.name} · {p.stockQuantity} un.</option>)}</select><Button type="button" onClick={addProduct} variant="outline" className="h-10 rounded-xl border-[#e4bdc9] bg-white text-[#a04162]"><Plus className="h-4 w-4" /></Button></div><div className="mt-3 space-y-2">{cartDetails.length ? cartDetails.map(line => <div key={line.productId} className="flex items-center gap-3 rounded-xl bg-white p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[#65364a]">{line.product?.name}</p><p className="mt-0.5 text-xs text-[#9e7986]">{formatCurrency(line.product?.salePrice ?? 0)} por unidade</p></div><div className="flex items-center gap-1"><Button type="button" variant="ghost" onClick={() => setCart(c => c.map(i => i.productId === line.productId ? { ...i, quantity: Math.max(1, i.quantity - 1) } : i))} className="h-7 w-7 rounded-lg p-0 text-[#9f4166]"><CircleMinus className="h-4 w-4" /></Button><span className="w-5 text-center text-sm font-bold text-[#65364a]">{line.quantity}</span><Button type="button" variant="ghost" onClick={() => setCart(c => c.map(i => i.productId === line.productId ? { ...i, quantity: i.quantity + 1 } : i))} className="h-7 w-7 rounded-lg p-0 text-[#9f4166]"><Plus className="h-4 w-4" /></Button></div><Button type="button" variant="ghost" onClick={() => setCart(c => c.filter(i => i.productId !== line.productId))} className="h-7 w-7 rounded-lg p-0 text-[#b44b67]"><Trash2 className="h-4 w-4" /></Button></div>) : <p className="py-4 text-center text-xs text-[#9e7986]">Nenhum produto selecionado.</p>}</div></div><div className="flex items-end justify-between gap-4 rounded-2xl bg-[#f8e5eb] p-4"><div className="w-32 space-y-2"><Label>Desconto (R$)</Label><Input type="number" min="0" step="0.01" value={discount} onChange={e => setDiscount(e.target.value)} className="h-9 rounded-xl bg-white" /></div><div className="text-right"><p className="text-xs text-[#936c7a]">Total da venda</p><p className="mt-1 font-display text-3xl font-bold text-[#8c3154]">{formatCurrency(total)}</p></div></div><Button disabled={createSale.isPending || !products.data?.length} className="h-11 w-full rounded-xl bg-[#b65378] hover:bg-[#9f4166]">{createSale.isPending ? "Confirmando..." : "Confirmar venda"}</Button></form></DialogContent></Dialog>} />

      <section className="card-soft overflow-hidden rounded-2xl border border-[#f0e4e7] bg-white">
        <div className="flex items-center justify-between border-b border-[#f4ebed] px-5 py-4">
          <div><h2 className="font-display text-2xl font-semibold text-[#65364a]">Histórico de vendas</h2><p className="mt-1 text-xs text-[#a17d89]">Vendas registradas pela sua equipe.</p></div>
          <ReceiptText className="h-5 w-5 text-[#b65378]" />
        </div>
        {sales.isLoading ? <div className="p-8 text-sm text-muted-foreground">Carregando vendas...</div> : sales.data?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left">
              <thead className="bg-[#fffafb] text-[10px] tracking-[0.14em] text-[#9f7b87]">
                <tr><th className="px-5 py-3">VENDA</th><th className="px-4 py-3">CLIENTE</th><th className="px-4 py-3">PAGAMENTO</th><th className="px-4 py-3">DATA</th><th className="px-5 py-3 text-right">TOTAL</th>{isMaster ? <th className="px-4 py-3 text-right">AÇÕES</th> : null}</tr>
              </thead>
              <tbody className="divide-y divide-[#f5edef]">
                {sales.data.map(sale => (
                  <tr key={sale.id} className="hover:bg-[#fffafb]">
                    <td className="px-5 py-4 text-xs font-bold text-[#a13e60]">{sale.number}</td>
                    <td className="px-4 py-4 text-sm font-semibold text-[#66374a]">{sale.customerName || "Balcão"}</td>
                    <td className="px-4 py-4"><Badge className="border-0 bg-[#f8eaf0] text-[#946275]">{formatPaymentMethod(sale.paymentMethod)}</Badge></td>
                    <td className="px-4 py-4 text-sm text-[#80606c]">{formatDate(sale.createdAt)}</td>
                    <td className="px-5 py-4 text-right text-sm font-bold text-[#93405d]">{formatCurrency(sale.total)}</td>
                    {isMaster ? (
                      <td className="px-4 py-4 text-right">
                        <div className="flex justify-end gap-2">
                          <Button type="button" variant="ghost" size="sm" onClick={() => openEdit(sale as SaleRow)} className="h-8 w-8 rounded-lg p-0 text-[#b65378] hover:bg-[#f8e5eb]"><Pencil className="h-4 w-4" /></Button>
                          <Button type="button" variant="ghost" size="sm" onClick={() => setDeletingSale(sale as SaleRow)} className="h-8 w-8 rounded-lg p-0 text-[#b44b67] hover:bg-[#f8e5eb]"><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="p-5"><EmptyState title="Nenhuma venda registrada" description="Assim que uma venda for confirmada, ela aparecerá neste histórico." /></div>}
      </section>

      {/* Edit Sale Dialog */}
      <Dialog open={editOpen} onOpenChange={open => { if (!open) { setEditOpen(false); setEditingSale(null); setEditForm(emptyEditForm); } }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl border-[#ead7dc] sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl text-[#623448]">Editar venda {editingSale?.number}</DialogTitle>
            <DialogDescription>O estoque será ajustado automaticamente após salvar as alterações.</DialogDescription>
          </DialogHeader>
          {saleDetails.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Carregando dados da venda...</p> : (
            <form onSubmit={submitEdit} className="space-y-5 pt-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2"><Label>Cliente</Label><select value={editForm.customerId} onChange={e => setEditForm(f => ({ ...f, customerId: e.target.value }))} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="">Venda no balcão</option>{customers.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div className="space-y-2"><Label>Forma de pagamento</Label><select value={editForm.paymentMethod} onChange={e => setEditForm(f => ({ ...f, paymentMethod: e.target.value }))} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="pix">Pix</option><option value="dinheiro">Dinheiro</option><option value="cartao_credito">Cartão de crédito</option><option value="cartao_debito">Cartão de débito</option><option value="transferencia">Transferência</option><option value="outro">Outro</option></select></div>
              </div>
              <div className="rounded-2xl border border-[#f0dfe4] bg-[#fffafb] p-4">
                <Label>Produtos</Label>
                <div className="mt-2 flex gap-2">
                  <select value={editSelectedProduct} onChange={e => setEditSelectedProduct(e.target.value)} className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-white px-3 text-sm"><option value="">Adicionar produto</option>{products.data?.filter(p => p.active && p.stockQuantity > 0).map(p => <option key={p.id} value={p.id}>{p.name} · {p.stockQuantity} un.</option>)}</select>
                  <Button type="button" onClick={addEditProduct} variant="outline" className="h-10 rounded-xl border-[#e4bdc9] bg-white text-[#a04162]"><Plus className="h-4 w-4" /></Button>
                </div>
                <div className="mt-3 space-y-2">
                  {editCartDetails.length ? editCartDetails.map(line => (
                    <div key={line.productId} className="flex items-center gap-3 rounded-xl bg-white p-3">
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[#65364a]">{line.product?.name}</p><p className="mt-0.5 text-xs text-[#9e7986]">{formatCurrency(line.product?.salePrice ?? 0)} por unidade</p></div>
                      <div className="flex items-center gap-1">
                        <Button type="button" variant="ghost" onClick={() => setEditForm(f => ({ ...f, cart: f.cart.map(i => i.productId === line.productId ? { ...i, quantity: Math.max(1, i.quantity - 1) } : i) }))} className="h-7 w-7 rounded-lg p-0 text-[#9f4166]"><CircleMinus className="h-4 w-4" /></Button>
                        <span className="w-5 text-center text-sm font-bold text-[#65364a]">{line.quantity}</span>
                        <Button type="button" variant="ghost" onClick={() => setEditForm(f => ({ ...f, cart: f.cart.map(i => i.productId === line.productId ? { ...i, quantity: i.quantity + 1 } : i) }))} className="h-7 w-7 rounded-lg p-0 text-[#9f4166]"><Plus className="h-4 w-4" /></Button>
                      </div>
                      <Button type="button" variant="ghost" onClick={() => setEditForm(f => ({ ...f, cart: f.cart.filter(i => i.productId !== line.productId) }))} className="h-7 w-7 rounded-lg p-0 text-[#b44b67]"><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  )) : <p className="py-4 text-center text-xs text-[#9e7986]">Nenhum produto selecionado.</p>}
                </div>
              </div>
              <div className="flex items-end justify-between gap-4 rounded-2xl bg-[#f8e5eb] p-4">
                <div className="w-32 space-y-2"><Label>Desconto (R$)</Label><Input type="number" min="0" step="0.01" value={editForm.discount} onChange={e => setEditForm(f => ({ ...f, discount: e.target.value }))} className="h-9 rounded-xl bg-white" /></div>
                <div className="text-right"><p className="text-xs text-[#936c7a]">Total da venda</p><p className="mt-1 font-display text-3xl font-bold text-[#8c3154]">{formatCurrency(editTotal)}</p></div>
              </div>
              <Button disabled={updateSale.isPending} className="h-11 w-full rounded-xl bg-[#b65378] hover:bg-[#9f4166]">{updateSale.isPending ? "Salvando..." : "Salvar alterações"}</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deletingSale} onOpenChange={open => { if (!open) setDeletingSale(null); }}>
        <AlertDialogContent className="rounded-2xl border-[#ead7dc]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl text-[#623448]">Excluir venda {deletingSale?.number}</AlertDialogTitle>
            <AlertDialogDescription>Tem certeza que deseja excluir esta venda? Essa ação poderá alterar o estoque e não poderá ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deletingSale && deleteSale.mutate({ id: deletingSale.id })} className="rounded-xl bg-[#b44b67] hover:bg-[#9c3550]">Excluir venda</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
