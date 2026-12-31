import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { filterCatalogProducts, getCatalogStatus, hasCatalogDiscount } from "@shared/catalog";
import { ArrowRight, Download, MessageCircle, PackageOpen, Search, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "wouter";

function statusFor(stock: number, minimum: number) {
  const label = getCatalogStatus(stock, minimum);
  const className = label === "Disponível" ? "bg-[#e8f5ee] text-[#397b5b]" : label === "Pouco estoque" ? "bg-[#fff0d9] text-[#a56b27]" : "bg-[#f3edef] text-[#8b6f78]";
  return { label, className };
}

export default function Vitrine() {
  const products = trpc.catalog.products.publicList.useQuery();
  const items = products.data?.filter(item => item.active && item.stockQuantity > 0) ?? [];
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const categories = useMemo(() => Array.from(new Set(items.map(item => item.categoryName).filter((item): item is string => Boolean(item)))).sort((a, b) => a.localeCompare(b)), [items]);
  const filteredItems = useMemo(() => filterCatalogProducts(items, search, category), [category, items, search]);

  return (
    <main className="min-h-screen bg-[#fffafb] text-[#633548]">
      <header className="border-b border-[#f0e1e5] bg-white/85 px-5 py-4 backdrop-blur-md sm:px-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <Link href="/vitrine" className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f8e1e7] text-[#b65378]"><Sparkles className="h-5 w-5" /></div>
            <div><p className="font-display text-2xl font-bold leading-none text-[#702c4b]">Bia Beauty</p><p className="mt-1 text-[10px] font-semibold tracking-[0.18em] text-[#b65378]">COSMÉTICOS</p></div>
          </Link>
          <Button asChild variant="outline" className="h-10 rounded-xl border-[#e5c4ce] bg-white text-xs font-bold text-[#9f4166] hover:bg-[#fff3f6]"><a href="/api/catalog.pdf" download><Download className="mr-2 h-4 w-4" />Baixar catálogo PDF</a></Button>
        </div>
      </header>
      <section className="mx-auto max-w-7xl px-5 pb-8 pt-12 sm:px-10 sm:pt-16">
        <div className="relative overflow-hidden rounded-[2rem] bg-[#b65378] px-7 py-10 text-[#fff8fa] shadow-[0_24px_70px_rgba(182,83,120,0.2)] sm:px-12 sm:py-14">
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full border border-white/20" /><div className="absolute -bottom-28 -left-20 h-80 w-80 rounded-full border-[24px] border-[#e7a2b6]/35" />
          <div className="relative max-w-2xl"><p className="text-xs font-semibold tracking-[0.22em] text-[#ffe2eb]">VITRINE BIA BEAUTY</p><h1 className="mt-4 font-display text-5xl leading-[0.98] sm:text-7xl">Escolhas para realçar sua beleza.</h1><p className="mt-5 max-w-xl text-sm leading-6 text-white/78 sm:text-base">Conheça nossos produtos cosméticos e consulte a disponibilidade em tempo real.</p></div>
        </div>
        <div className="mb-6 mt-12 flex flex-col gap-5"><div className="flex items-end justify-between gap-4"><div><p className="text-xs font-semibold tracking-[0.2em] text-[#b65378]">CATÁLOGO</p><h2 className="mt-2 font-display text-4xl text-[#65364a]">Produtos selecionados</h2></div><span className="hidden text-sm text-[#9a7884] sm:block">{filteredItems.length} de {items.length} itens</span></div><div className="grid gap-3 sm:grid-cols-[1fr_220px]"><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#b27689]" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar por nome, marca ou SKU" className="h-11 w-full rounded-xl border border-[#ead7dc] bg-white pl-10 pr-4 text-sm text-[#633548] outline-none transition focus:border-[#b65378] focus:ring-2 focus:ring-[#f4dce4]" /></label><select value={category} onChange={event => setCategory(event.target.value)} className="h-11 rounded-xl border border-[#ead7dc] bg-white px-3 text-sm text-[#633548] outline-none focus:border-[#b65378] focus:ring-2 focus:ring-[#f4dce4]"><option value="all">Todas as categorias</option>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select></div></div>
        {products.isError ? <div className="rounded-2xl border border-[#f0d5dc] bg-white p-8 text-center text-sm text-[#a04463]">Não foi possível carregar a vitrine. Atualize a página e tente novamente.</div> : products.isLoading ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{[1,2,3,4].map(item => <div key={item} className="h-64 animate-pulse rounded-2xl bg-[#f8edf0]" />)}</div> : filteredItems.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{filteredItems.map(item => { const status = statusFor(item.stockQuantity, item.minStock); const hasDiscount = hasCatalogDiscount(item.salePrice, item.discountPrice); return <article key={item.id} className="group overflow-hidden rounded-2xl border border-[#f0e1e5] bg-white shadow-[0_12px_30px_rgba(115,54,77,0.06)] transition-transform hover:-translate-y-1"><div className="flex h-44 items-center justify-center bg-gradient-to-br from-[#fff0f4] to-[#f8e0e7] text-[#c26b8d]">{item.imageUrl ? <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" /> : <PackageOpen className="h-14 w-14 stroke-[1.2] transition-transform group-hover:scale-110" />}</div><div className="p-5"><div className="flex items-start justify-between gap-2"><div><p className="text-xs font-semibold tracking-[0.12em] text-[#b65378]">{item.sku}</p><h3 className="mt-2 min-h-12 text-base font-semibold leading-6 text-[#633548]">{item.name}</h3></div>{hasDiscount ? <Badge className="border-0 bg-[#f7d3de] text-[#a33e63]">Oferta</Badge> : null}</div>{item.description ? <p className="mt-2 line-clamp-2 text-xs leading-5 text-[#9a7884]">{item.description}</p> : null}{item.ingredients ? <p className="mt-1 line-clamp-1 text-[11px] text-[#b27689]">Ingredientes: {item.ingredients}</p> : null}<div className="mt-4 flex items-end justify-between gap-3">{item.salePrice > 0 ? <div>{hasDiscount ? <><p className="text-xs text-[#aa8791] line-through">{formatCurrency(item.salePrice)}</p><p className="text-xl font-bold text-[#b65378]">{formatCurrency(item.discountPrice!)}</p></> : <p className="text-xl font-bold text-[#633548]">{formatCurrency(item.salePrice)}</p>}</div> : <p className="text-sm font-semibold text-[#b45370]">Valor sob consulta</p>}<Badge className={`border-0 text-[10px] ${status.className}`}>{status.label}</Badge></div><a href={`https://wa.me/?text=${encodeURIComponent(`Confira este produto na Bia Beauty: ${item.name} - ${item.salePrice > 0 ? formatCurrency(item.salePrice) : "Valor sob consulta"}`)}`} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-[#e8f5ee] py-2 text-xs font-bold text-[#2d7a55] transition-colors hover:bg-[#d0ecd8]"><MessageCircle className="h-4 w-4" />Compartilhar no WhatsApp</a></div></article>; })}</div> : <div className="rounded-2xl border border-dashed border-[#e7cdd4] bg-white p-12 text-center text-sm text-[#9a7884]">{items.length ? "Nenhum produto corresponde aos filtros atuais." : "Nenhum produto disponível no momento."}</div>}
        <div className="mt-10 flex justify-center"><Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#9f4166] hover:text-[#7f2e50]">Acessar gestão da loja <ArrowRight className="h-4 w-4" /></Link></div>
      </section>
      <footer className="border-t border-[#f0e1e5] bg-white px-5 py-8 sm:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-2xl border border-[#f0dfe4] bg-[#fff8fa] p-6">
            <p className="text-xs font-bold tracking-[0.16em] text-[#b65378]">AVISO DE SEGURANÇA</p>
            <p className="mt-3 text-sm leading-6 text-[#7a5560]">Uso externo. Não ingerir. Evite contato com os olhos. Em caso de irritação, suspenda o uso. Mantenha fora do alcance de crianças e animais. Conserve o produto conforme as orientações da embalagem. Antes de utilizar, leia atentamente as informações e recomendações do fabricante.</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
