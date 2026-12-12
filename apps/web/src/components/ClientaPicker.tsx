"use client";
import { fiadosDe, fmtUsd } from "@navi/core";
import { useId, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { Icon } from "./Icon";
import { Avatar } from "./ui";

const normal = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Campo de clienta con lista desplegable que se puede recorrer con scroll o con las flechas. */
export function ClientaPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { datos, hoy } = useStore();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [activo, setActivo] = useState(0);
  const lista = useRef<HTMLUListElement>(null);

  const info = useMemo(() => {
    const compras = new Map<string, number>();
    for (const v of datos.ventas) compras.set(v.cliente, (compras.get(v.cliente) ?? 0) + v.cantidad);
    const deuda = new Map(fiadosDe(datos, hoy).map((d) => [d.cliente, d.falta]));
    return datos.clientes
      .map((c) => ({ nombre: c.nombre, piezas: compras.get(c.nombre) ?? 0, debe: deuda.get(c.nombre) ?? 0 }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [datos, hoy]);

  const q = normal(value);
  const filtradas = q ? info.filter((c) => normal(c.nombre).includes(q)) : info;
  const exacta = info.some((c) => normal(c.nombre) === q);
  const opciones = [...filtradas.map((c) => c.nombre), ...(q && !exacta ? [`+${value.trim()}`] : [])];

  const elegir = (o: string) => {
    onChange(o.startsWith("+") ? o.slice(1) : o);
    setOpen(false);
  };
  const mover = (d: number) => {
    const n = Math.max(0, Math.min(opciones.length - 1, activo + d));
    setActivo(n);
    lista.current?.children[n]?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="picker" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <div className="input-wrap">
        <Icon name="users" size={22} />
        <input
          className="input cream"
          role="combobox"
          aria-expanded={open}
          aria-controls={id}
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          placeholder="Busca o escribe el nombre"
          onFocus={() => { setOpen(true); setActivo(0); }}
          onChange={(e) => { onChange(e.target.value); setOpen(true); setActivo(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); if (!open) setOpen(true); else mover(1); }
            else if (e.key === "ArrowUp") { e.preventDefault(); mover(-1); }
            else if (e.key === "Enter" && open && opciones[activo]) { e.preventDefault(); elegir(opciones[activo]); }
            else if (e.key === "Escape") setOpen(false);
          }}
        />
        {value && (
          <button type="button" className="picker-x" onClick={() => { onChange(""); setOpen(true); }} aria-label="Borrar cliente" title="Borrar cliente">
            <Icon name="close" size={16} stroke={2.2} />
          </button>
        )}
      </div>
      {open && opciones.length > 0 && (
        <ul className="picker-list" id={id} role="listbox" ref={lista}>
          {opciones.map((o, i) => {
            const nueva = o.startsWith("+");
            const c = nueva ? null : info.find((x) => x.nombre === o)!;
            return (
              <li
                key={o}
                role="option"
                aria-selected={i === activo}
                tabIndex={-1}
                className={i === activo ? "on" : undefined}
                onMouseEnter={() => setActivo(i)}
                onMouseDown={(e) => { e.preventDefault(); elegir(o); }}
              >
                {nueva ? (
                  <>
                    <span className="picker-new"><Icon name="plus" size={16} stroke={2.4} /></span>
                    <span className="grow">Cliente nuevo: <b>{o.slice(1)}</b></span>
                  </>
                ) : (
                  <>
                    <Avatar nombre={c!.nombre} tono={c!.debe > 0 ? "warn" : "ok"} size="sm" />
                    <span className="grow">
                      <span className="bold">{c!.nombre}</span>
                      <span className="tiny muted" style={{ display: "block" }}>{c!.piezas ? `${c!.piezas} ${c!.piezas === 1 ? "pieza comprada" : "piezas compradas"}` : "Sin compras"}</span>
                    </span>
                    {c!.debe > 0 && <span className="pill md warn">Debe {fmtUsd(c!.debe)}</span>}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
