"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

export interface Opcion { value: string; label: string; hint?: string }

/** Desplegable con el estilo de Navi (la lista nativa del navegador no se puede pintar). */
export function Select({
  value, onChange, options, placeholder = "Elegir", ariaLabel, sm, cream, style,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Opcion[];
  placeholder?: string;
  ariaLabel?: string;
  sm?: boolean;
  cream?: boolean;
  style?: CSSProperties;
}) {
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; arriba: boolean; alto: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const busca = useRef({ texto: "", t: 0 });
  const id = useId();
  const sel = options.find((o) => o.value === value);

  const colocar = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const alto = Math.min(300, options.length * 40 + 12);
    const abajo = window.innerHeight - r.bottom - 12;
    const arriba = abajo < alto && r.top > abajo;
    setPos({ left: r.left, top: arriba ? r.top - 6 : r.bottom + 6, width: Math.max(r.width, 180), arriba, alto: Math.min(alto, (arriba ? r.top : abajo) - 12) });
  };
  const abrir = () => {
    colocar();
    setActivo(Math.max(0, options.findIndex((o) => o.value === value)));
    setAbierto(true);
  };
  const cerrar = (foco = true) => {
    setAbierto(false);
    if (foco) btn.current?.focus();
  };
  const elegir = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    cerrar();
  };

  useLayoutEffect(() => {
    if (!abierto) return;
    lista.current?.querySelector<HTMLElement>(`[data-i="${activo}"]`)?.scrollIntoView({ block: "nearest" });
  }, [abierto, activo]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!lista.current?.contains(t) && !btn.current?.contains(t)) cerrar(false);
    };
    const mover = (e: Event) => {
      if (lista.current?.contains(e.target as Node)) return;
      colocar();
    };
    document.addEventListener("mousedown", fuera);
    window.addEventListener("scroll", mover, true);
    window.addEventListener("resize", mover);
    return () => {
      document.removeEventListener("mousedown", fuera);
      window.removeEventListener("scroll", mover, true);
      window.removeEventListener("resize", mover);
    };
  });

  const teclas = (e: React.KeyboardEvent) => {
    if (!abierto) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); abrir(); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActivo((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActivo((a) => Math.max(0, a - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActivo(0); }
    else if (e.key === "End") { e.preventDefault(); setActivo(options.length - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(activo); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); }
    else if (e.key === "Tab") cerrar(false);
    else if (e.key.length === 1) {
      const ahora = Date.now();
      busca.current.texto = (ahora - busca.current.t > 700 ? "" : busca.current.texto) + e.key.toLowerCase();
      busca.current.t = ahora;
      const sinTilde = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      const i = options.findIndex((o) => sinTilde(o.label).startsWith(sinTilde(busca.current.texto)));
      if (i >= 0) setActivo(i);
    }
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`input select-btn${sm ? " sm" : ""}${cream ? " cream" : ""}${abierto ? " abierto" : ""}`}
        style={style}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        aria-label={ariaLabel} title={ariaLabel}
        onClick={() => (abierto ? cerrar() : abrir())}
        onKeyDown={teclas}
      >
        <span className={`ellipsis${sel ? "" : " muted"}`}>{sel?.label ?? placeholder}</span>
        <Icon name="right" size={16} stroke={2.2} />
      </button>
      {abierto && pos && createPortal(
        <ul
          ref={lista}
          id={id}
          role="listbox"
          aria-label={ariaLabel}
          className={`select-lista${pos.arriba ? " arriba" : ""}`}
          style={{ left: pos.left, minWidth: pos.width, maxWidth: Math.max(pos.width, 320), maxHeight: pos.alto, ...(pos.arriba ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}
          onKeyDown={teclas}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              data-i={i}
              role="option"
              aria-selected={o.value === value}
              className={i === activo ? "activo" : undefined}
              onMouseEnter={() => setActivo(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => elegir(i)}
            >
              <span className="grow ellipsis">{o.label}</span>
              {o.hint && <span className="tiny muted">{o.hint}</span>}
              {o.value === value && <Icon name="check" size={16} stroke={2.4} />}
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </>
  );
}
