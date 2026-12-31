import type { LucideIcon } from "lucide-react";

export function MetricCard({ icon: Icon, label, value, detail, tone = "rose" }: { icon: LucideIcon; label: string; value: string; detail: string; tone?: "rose" | "plum" | "gold" | "green" }) {
  const tones = {
    rose: "bg-[#fae7ed] text-[#ad4569]",
    plum: "bg-[#eee8f2] text-[#755079]",
    gold: "bg-[#fff1d9] text-[#b07724]",
    green: "bg-[#e8f4ee] text-[#3a8563]",
  };
  return (
    <section className="card-soft rounded-2xl border border-[#f0e4e7] bg-white p-5 transition-transform duration-200 hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-4"><div><p className="text-[11px] font-bold tracking-[0.14em] text-[#9c7885]">{label.toUpperCase()}</p><p className="mt-3 text-2xl font-bold tracking-tight text-[#5a3041]">{value}</p></div><div className={`grid h-10 w-10 place-items-center rounded-xl ${tones[tone]}`}><Icon className="h-5 w-5" /></div></div>
      <p className="mt-3 text-xs leading-5 text-[#987581]">{detail}</p>
    </section>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="rounded-2xl border border-dashed border-[#e7cfd6] bg-[#fff9fa] px-5 py-10 text-center"><p className="font-display text-xl font-semibold text-[#704056]">{title}</p><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#96737f]">{description}</p></div>;
}

export function QueryError({ description, onRetry }: { description: string; onRetry: () => void }) {
  return <div className="rounded-2xl border border-[#f0cfd8] bg-[#fff7f8] px-5 py-10 text-center"><p className="font-display text-2xl font-semibold text-[#8d3454]">Não foi possível carregar estes dados</p><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#96737f]">{description}</p><button onClick={onRetry} className="mt-5 rounded-xl bg-[#b65378] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#9f4166] active:scale-[0.97]">Tentar novamente</button></div>;
}
