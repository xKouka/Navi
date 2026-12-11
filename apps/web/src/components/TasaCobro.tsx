"use client";
import { fmtNum, parseMonto } from "@navi/core";
import { useState } from "react";
import { useStore } from "@/lib/store";

/**
 * Tasa de un cobro en Bs. Arranca en la del BCV; si el cliente paga a otra (más alta), se escribe aquí
 * y queda guardada en esa venta o abono. Así el cuadre de Bs del cierre coincide con lo que entró al banco.
 */
export function useTasaCobro() {
  const { datos } = useStore();
  const bcv = datos.ajustes.tasaHoy;
  const [texto, setTexto] = useState("");
  const n = parseMonto(texto);
  const propia = texto.trim() !== "" && isFinite(n) && n > 0;
  return { tasa: propia ? Math.round(n * 100) / 100 : bcv, bcv, propia, texto, setTexto, reiniciar: () => setTexto("") };
}

export function TasaCobro({ t }: { t: ReturnType<typeof useTasaCobro> }) {
  const dif = t.propia && t.bcv > 0 ? (t.tasa / t.bcv - 1) * 100 : 0;
  return (
    <div className="tasa-cobro">
      <span className="label" style={{ margin: 0 }}>Tasa</span>
      <div className="input-wrap">
        <input
          className="input num"
          inputMode="decimal"
          value={t.texto}
          onChange={(e) => t.setTexto(e.target.value)}
          placeholder={t.bcv ? fmtNum(t.bcv) : "Escribe la tasa"}
          aria-label="Tasa de este cobro en Bs por dólar"
          title="Si el cliente te paga a otra tasa, escríbela aquí"
        />
        <span className="suffix">Bs/$</span>
      </div>
      {t.propia ? (
        <span className="tasa-cobro-nota">
          <b className={dif >= 0 ? undefined : "clay"}>{dif >= 0 ? "+" : ""}{fmtNum(Math.round(dif * 10) / 10)}% vs BCV</b>
          {t.bcv > 0 && <button type="button" className="link-btn" onClick={t.reiniciar}>Usar BCV</button>}
        </span>
      ) : (
        <span className="tasa-cobro-nota muted">{t.bcv ? "BCV de hoy" : "Falta la tasa BCV"}</span>
      )}
    </div>
  );
}
