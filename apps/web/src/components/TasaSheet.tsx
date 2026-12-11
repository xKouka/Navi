"use client";
import { fmtCorta, fmtNum, parseMonto } from "@navi/core";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { usePermiso } from "@/lib/acceso";
import { Icon } from "./Icon";
import { Sheet } from "./ui";

export function TasaSheet({ onClose }: { onClose: () => void }) {
  const { datos, hoy, guardarAjustes, aviso, bcv, actualizarTasa } = useStore();
  const puedeEditar = usePermiso("ajustes").editar;
  const a = datos.ajustes;
  const [manual, setManual] = useState(a.tasaFuente === "manual");
  const [v, setV] = useState(String(a.tasaHoy || ""));
  const n = parseMonto(v);
  const ok = isFinite(n) && n > 0;
  const hora = bcv.capturada ? new Date(bcv.capturada).toLocaleString("es-VE", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null;

  return (
    <Sheet title="Tasa BCV" onClose={onClose}>
      <div className="tasa-oficial">
        <div className="row between" style={{ alignItems: "flex-start" }}>
          <div>
            <div className="label">{a.tasaFuente === "manual" ? "Estás usando una tasa escrita a mano" : "Tasa oficial del BCV"}</div>
            <div className="num xbold" style={{ fontSize: 32, marginTop: 4 }}>{fmtNum(a.tasaHoy)} <span style={{ fontSize: 18 }}>Bs</span></div>
            <div className="small muted" style={{ marginTop: 2 }}>
              {a.tasaFecha ? `Vigente desde el ${fmtCorta(a.tasaFecha)}` : "Sin fecha"}
              {a.tasaFuente === "bcv" ? " · se actualiza sola" : ""}
            </div>
          </div>
          <span className={`pill md ${bcv.estado === "error" ? "bad" : bcv.estado === "ok" ? "ok" : ""}`}>
            <Icon name={bcv.estado === "error" ? "alert" : bcv.estado === "ok" ? "okc" : "clock"} size={12} stroke={2.2} />
            {bcv.estado === "error" ? "Sin conexión" : bcv.estado === "ok" ? "Conectada" : "Buscando…"}
          </span>
        </div>
        <button
          type="button"
          className="btn light block mt12"
          disabled={bcv.estado === "cargando"}
          onClick={async () => {
            await actualizarTasa(true);
            setManual(false);
            aviso("Tasa del BCV al día");
          }}
        >
          <Icon name="swap" size={18} stroke={2} />
          {a.tasaFuente === "manual" ? "Volver a la tasa del BCV" : "Buscar de nuevo"}
        </button>
        <p className="tiny muted" style={{ margin: "10px 0 0", lineHeight: 1.5 }}>
          La app la trae sola de bcv.today al abrirse y cada 30 minutos{hora ? `. Última consulta: ${hora}` : ""}.
          El BCV la publica en la tarde y casi siempre rige desde el día hábil siguiente.
        </p>
      </div>

      {!puedeEditar ? null : !manual ? (
        <button type="button" className="link-gold mt16" onClick={() => setManual(true)}>Escribir otra tasa a mano</button>
      ) : (
        <form
          className="mt16"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ok) return;
            await guardarAjustes({ tasaHoy: n, tasaFecha: hoy, tasaFuente: "manual" });
            aviso("Tasa guardada");
            onClose();
          }}
        >
          <label className="field">
            <span className="label">Bs por cada dólar</span>
            <div className="input-wrap">
              <input className="input" inputMode="decimal" autoFocus value={v} onChange={(e) => setV(e.target.value)} style={{ paddingLeft: 14, fontSize: 20 }} />
              <span className="suffix">Bs</span>
            </div>
          </label>
          <p className="small muted">Se usa hasta que el BCV publique una tasa nueva. Entonces la app vuelve sola a la oficial.</p>
          <button className="btn block lg mt8" disabled={!ok}>Usar esta tasa</button>
        </form>
      )}
    </Sheet>
  );
}
