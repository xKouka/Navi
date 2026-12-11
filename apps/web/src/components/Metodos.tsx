"use client";
import { METODOS_EN_USO, type Metodo } from "@navi/core";

export const ETIQUETA: Record<Metodo, [string, string]> = {
  "Pago móvil (Bs)": ["Pago móvil", "Bs"],
  "Transferencia (Bs)": ["Transferencia", "Bs"],
  "Efectivo (Bs)": ["Efectivo", "Bs"],
  "Efectivo ($)": ["Efectivo", "$"],
  "Binance (USDT)": ["Binance", "USDT"],
  "Zelle ($)": ["Zelle", "$"],
};

/** Botones para elegir cómo se pagó (o cómo se devuelve el dinero). */
export function MetodoPicker({ value, onChange }: { value: Metodo | null; onChange: (m: Metodo) => void }) {
  return (
    <div className="metodos">
      {METODOS_EN_USO.map((m) => (
        <button key={m} type="button" className="metodo" aria-pressed={value === m} onClick={() => onChange(m)}>
          {ETIQUETA[m][0]} <small>{ETIQUETA[m][1]}</small>
        </button>
      ))}
    </div>
  );
}
