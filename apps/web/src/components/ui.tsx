"use client";
import { antiguedad, type EstadoStock, type EstadoVenta, type Producto } from "@navi/core";
import { useEffect, type ReactNode } from "react";
import { Icon } from "./Icon";

export function Photo({ p, size, dim, radius = 12 }: { p: Pick<Producto, "foto" | "descripcion">; size: number | string; dim?: boolean; radius?: number }) {
  const s = typeof size === "number" ? `${size}px` : size;
  return (
    <div className={`photo${dim ? " dim" : ""}`} style={{ width: s, height: s, borderRadius: radius }}>
      {p.foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.foto} alt="" loading="lazy" />
      ) : (
        <Icon name="star" size={typeof size === "number" ? Math.round(size * 0.42) : 40} />
      )}
    </div>
  );
}

const ESTADO: Record<EstadoStock | EstadoVenta, [string, "okc" | "alert" | "xc" | "clock"]> = {
  OK: ["ok", "okc"],
  Reponer: ["warn", "alert"],
  Agotado: ["bad", "xc"],
  Pagado: ["ok", "okc"],
  Fiado: ["warn", "clock"],
};
export function Estado({ e, size = "md" }: { e: EstadoStock | EstadoVenta; size?: "sm" | "md" }) {
  const [cls, ic] = ESTADO[e];
  return (
    <span className={`pill ${size} ${cls}`}>
      <Icon name={ic} size={size === "sm" ? 11 : 12} stroke={2.2} />
      {e}
    </span>
  );
}

export const tonoDias = (dias: number) => {
  const a = antiguedad(dias);
  return a === "vieja" ? "bad" : a === "dos" ? "warn" : "ok";
};
export function Hace({ dias }: { dias: number }) {
  return (
    <span className={`pill sm ${tonoDias(dias)}`}>
      <Icon name="clock" size={11} stroke={2.2} />
      {dias === 0 ? "Hoy" : dias === 1 ? "Hace 1 día" : `Hace ${dias} días`}
    </span>
  );
}

export function Avatar({ nombre, tono, size }: { nombre: string; tono: "ok" | "warn" | "bad"; size?: "sm" | "lg" }) {
  return <div className={`avatar ${tono}${size ? " " + size : ""}`}>{nombre.trim()[0]?.toUpperCase() || "?"}</div>;
}

export function Sheet({ title, onClose, children, ancho }: { title: string; onClose: () => void; children: ReactNode; ancho?: number }) {
  useEffect(() => {
    // Si un desplegable abierto ya usó el Escape, solo se cierra el desplegable.
    const k = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && onClose();
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} style={ancho ? { maxWidth: ancho } : undefined}>
        <div className="sheet-head">
          <h2 className="h2 grow" style={{ fontSize: 20 }}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar" title="Cerrar">
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} title={label} className="switch" onClick={() => onChange(!on)} />;
}

/** Enlace de WhatsApp. Sin número, abre WhatsApp para elegir el contacto. */
export const waLink = (telefono: string | null, texto: string) => {
  const num = (telefono || "").replace(/\D/g, "").replace(/^0/, "58");
  return `https://wa.me/${num}?text=${encodeURIComponent(texto)}`;
};
