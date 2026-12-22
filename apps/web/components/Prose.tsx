import type { ReactNode } from "react";

export function PageTitle({ title, lead }: { title: string; lead?: string }) {
  return (
    <div className="mb-6 space-y-2">
      <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
      {lead ? <p className="text-lg text-stone-700">{lead}</p> : null}
    </div>
  );
}

export function H2({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="mb-2 text-xl font-semibold">
      {children}
    </h2>
  );
}
