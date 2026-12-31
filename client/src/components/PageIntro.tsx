import { type ReactNode } from "react";

export function PageIntro({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="text-[10px] font-bold tracking-[0.2em] text-[#b65378]">{eyebrow}</p><h1 className="mt-1 font-display text-4xl font-semibold leading-none text-[#592c3f] sm:text-5xl">{title}</h1><p className="mt-3 max-w-xl text-sm leading-6 text-[#8a6874]">{description}</p></div>{action ? <div className="shrink-0">{action}</div> : null}</div>;
}
