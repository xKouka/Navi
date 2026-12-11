"use client";
import { nombreProducto } from "@navi/core";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useStore } from "@/lib/store";
import { Icon } from "./Icon";
import { Photo } from "./ui";

export function TopBar({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className="topbar">
      <div className="titles">
        <h1 className="h1">{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {children}
      <Buscador />
    </header>
  );
}

function Buscador() {
  const { datos } = useStore();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const res = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return null;
    const clientes = datos.clientes.filter((c) => c.nombre.toLowerCase().includes(t)).slice(0, 5);
    const prods = datos.productos
      .filter((p) => `${p.codigo} ${nombreProducto(p)}`.toLowerCase().includes(t))
      .slice(0, 6);
    return { clientes, prods };
  }, [q, datos]);
  return (
    <div className="buscador" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <div className="input-wrap">
        <Icon name="search" size={20} />
        <input
          className="input search"
          placeholder="Busca cliente, pieza o código"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          aria-label="Buscar"
        />
      </div>
      {open && res && (
        <div className="buscador-res">
          {res.clientes.map((c) => (
            <Link key={c.nombre} href={`/fiados/${encodeURIComponent(c.nombre)}`} onClick={() => { setQ(""); setOpen(false); }}>
              <Icon name="users" size={18} /> {c.nombre}
            </Link>
          ))}
          {res.prods.map((p) => (
            <Link key={p.codigo} href={`/stock?q=${encodeURIComponent(p.codigo)}`} onClick={() => { setQ(""); setOpen(false); }}>
              <Photo p={p} size={28} radius={8} />
              <span className="grow">{nombreProducto(p)}</span>
              <span className="tiny muted">{p.codigo}</span>
            </Link>
          ))}
          {!res.clientes.length && !res.prods.length && <div className="empty">No encontré nada con «{q}».</div>}
        </div>
      )}
    </div>
  );
}
