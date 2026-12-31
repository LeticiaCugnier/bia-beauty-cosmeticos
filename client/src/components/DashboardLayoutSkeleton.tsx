export function DashboardLayoutSkeleton() {
  return (
    <div className="flex min-h-screen bg-[#fffafb] text-[#65364a]">
      <aside className="hidden w-[280px] border-r border-[#f0e1e6] bg-white p-6 md:block">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 animate-pulse rounded-xl bg-[#f5d8e1]" />
          <div>
            <div className="h-4 w-28 animate-pulse rounded bg-[#edd0d9]" />
            <div className="mt-2 h-2.5 w-16 animate-pulse rounded bg-[#f5e4e8]" />
          </div>
        </div>
        <div className="mt-12 space-y-3">
          {["w-full", "w-11/12", "w-10/12", "w-full", "w-9/12"].map((width, index) => (
            <div key={index} className={`h-10 animate-pulse rounded-xl bg-[#fff0f3] ${width}`} />
          ))}
        </div>
      </aside>
      <main className="flex min-h-screen flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto flex h-16 w-16 animate-pulse items-center justify-center rounded-2xl bg-[#f7dce4] text-2xl font-semibold text-[#b65378]">B</div>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-[#b65378]">Bia Beauty</p>
          <h1 className="mt-3 font-display text-3xl text-[#65364a]">Carregando sua gestão</h1>
          <p className="mt-3 text-sm leading-6 text-[#967381]">Estamos preparando o painel. Isso leva apenas alguns instantes.</p>
          <div className="mx-auto mt-7 h-2 w-48 overflow-hidden rounded-full bg-[#f5e1e7]"><div className="h-full w-1/2 animate-pulse rounded-full bg-[#b65378]" /></div>
        </div>
      </main>
    </div>
  );
}
