"use client";
import { GASTOS_FUERA_DEL_CIERRE, TIPOS_GASTO, addDays, fmtBs, fmtCorta, fmtDiaMes, fmtUsd, monday, r2, sum, type Gasto, type Moneda, parseMonto } from "@navi/core";
import { useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Paginador, usePaginas } from "@/components/Paginas";
import { TopBar } from "@/components/TopBar";
import { Sheet } from "@/components/ui";
import { useStore } from "@/lib/store";
import { usePermiso } from "@/lib/acceso";

/** Rangos rápidos de fechas: [nombre, desde, hasta]. Vacío = sin límite. */
function rangos(hoy: string): [string, string, string][] {
  const inicioMes = hoy.slice(0, 8) + "01";
  const finMesPasado = addDays(inicioMes, -1);
  return [
    ["Todo", "", ""],
    ["Esta semana", monday(hoy), hoy],
    ["Este mes", inicioMes, hoy],
    ["Mes pasado", finMesPasado.slice(0, 8) + "01", finMesPasado],
  ];
}

const enUsd = (g: Gasto) => (g.pagadoEn === "Bs" ? (g.tasa ? r2(g.monto / g.tasa) : 0) : g.monto);

export default function Gastos() {
  const { datos, hoy } = useStore();
  const puedeEditar = usePermiso("gastos").editar;
  const [nuevo, setNuevo] = useState(false);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const lista = useMemo(
    () =>
      datos.gastos
        .filter((g) => (!desde || g.fecha >= desde) && (!hasta || g.fecha <= hasta))
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [datos.gastos, desde, hasta],
  );
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const pags = usePaginas(lista, tbodyRef, `${desde}|${hasta}`, { tabla: true, reserva: 140, minFilas: 8 });
  const atajos = rangos(hoy);
  const titulo =
    atajos.find(([, d, h]) => d === desde && h === hasta)?.[0].replace("Todo", "Todos los gastos") ??
    (desde && hasta ? `Del ${fmtCorta(desde)} al ${fmtCorta(hasta)}` : desde ? `Desde el ${fmtCorta(desde)}` : `Hasta el ${fmtCorta(hasta)}`);
  return (
    <>
      <TopBar title="Gastos" sub="Envíos, empaque, publicidad y otros. Bolsas e impresiones no cuentan en el cierre.">
        {puedeEditar && <button className="btn sm" style={{ marginTop: 2 }} onClick={() => setNuevo(true)}><Icon name="plus" size={16} stroke={2.4} />Anotar gasto</button>}
      </TopBar>
      <section className="card" style={{ padding: 24 }}>
        <div className="row" style={{ flexWrap: "wrap", gap: 10 }}>
          <div className="chips" role="group" aria-label="Rango de fechas">
            {atajos.map(([nombre, d, h]) => (
              <button key={nombre} className="chip" aria-pressed={desde === d && hasta === h} onClick={() => { setDesde(d); setHasta(h); }}>{nombre}</button>
            ))}
          </div>
          <div className="row fechas" style={{ gap: 6 }}>
            <label className="sr-only" htmlFor="g-desde">Desde</label>
            <input id="g-desde" className="input" type="date" value={desde} max={hasta || hoy} onChange={(e) => setDesde(e.target.value)} aria-label="Desde" />
            <span className="small muted">a</span>
            <input id="g-hasta" className="input" type="date" value={hasta} min={desde || undefined} max={hoy} onChange={(e) => setHasta(e.target.value)} aria-label="Hasta" />
          </div>
          <span className="grow" />
          <span className="small muted">
            <b style={{ color: "var(--olive)" }}>{titulo}</b> · {lista.length} {lista.length === 1 ? "gasto" : "gastos"} · Total <b className="num" style={{ color: "var(--olive)" }}>{fmtUsd(sum(lista, enUsd))}</b>
          </span>
        </div>
        <table className="table mt16">
          <thead><tr><th>Fecha</th><th>Concepto</th><th>Tipo</th><th className="r">Monto</th><th className="r">Tasa</th><th className="r">En $</th><th>En el cierre</th></tr></thead>
          <tbody ref={tbodyRef}>
            {pags.visibles.map((g) => (
              <tr key={g.id}>
                <td className="muted">{fmtDiaMes(g.fecha)}</td>
                <td className="bold">{g.concepto}</td>
                <td>{g.tipo}</td>
                <td className="r num">{g.pagadoEn === "Bs" ? fmtBs(g.monto) : g.pagadoEn === "USDT" ? `${g.monto} USDT` : fmtUsd(g.monto)}</td>
                <td className="r small muted num">{g.tasa ?? ""}</td>
                <td className="r bold num">{fmtUsd(enUsd(g))}</td>
                <td>{GASTOS_FUERA_DEL_CIERRE.includes(g.tipo) ? <span className="pill md">Va en el costo</span> : <span className="pill md ok"><Icon name="check" size={12} stroke={2.4} />Sí</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Paginador pagina={pags.pagina} total={pags.total} porPagina={pags.porPagina} cantidad={lista.length} irA={pags.irA} nombre={["gasto", "gastos"]} />
        {lista.length === 0 && <div className="empty">{datos.gastos.length ? "No hay gastos en estas fechas." : "Todavía no hay gastos."}</div>}
      </section>
      {nuevo && <NuevoGasto onClose={() => setNuevo(false)} />}
    </>
  );
}

function NuevoGasto({ onClose }: { onClose: () => void }) {
  const { datos, hoy, guardarGasto, aviso } = useStore();
  const [fecha, setFecha] = useState(hoy);
  const [concepto, setConcepto] = useState("");
  const [tipo, setTipo] = useState<string>("Delivery / envíos");
  const [pagadoEn, setPagadoEn] = useState<Moneda>("Bs");
  const [monto, setMonto] = useState("");
  const [tasa, setTasa] = useState(String(datos.ajustes.tasaHoy || ""));
  const n = (s: string) => parseMonto(s);
  const [guardando, setGuardando] = useState(false);
  const ok = concepto.trim() && n(monto) > 0 && (pagadoEn !== "Bs" || n(tasa) > 0);
  return (
    <Sheet title="Anotar gasto" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        if (!ok || guardando) return;
        setGuardando(true);
        try {
          await guardarGasto({ fecha, concepto: concepto.trim(), tipo, pagadoEn, monto: n(monto), tasa: pagadoEn === "Bs" ? n(tasa) : null, notas: "" });
          aviso("Gasto anotado");
          onClose();
        } catch {
          setGuardando(false);
        }
      }}>
        <label className="field"><span className="label">Concepto</span><input className="input" autoFocus value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="Envío a Porlamar" /></label>
        <div>
          <div className="label" style={{ marginBottom: 6 }}>Tipo</div>
          <div className="chips" style={{ flexWrap: "wrap" }}>
            {TIPOS_GASTO.map((t) => <button type="button" key={t} className="chip sm" aria-pressed={tipo === t} onClick={() => setTipo(t)}>{t}</button>)}
          </div>
        </div>
        <div className="row">
          <div className="segmented" style={{ width: 180 }}>
            {(["Bs", "$", "USDT"] as const).map((m) => <button type="button" key={m} aria-pressed={pagadoEn === m} onClick={() => setPagadoEn(m)}>{m}</button>)}
          </div>
          <label className="field grow"><span className="sr-only">Monto</span><input className="input" inputMode="decimal" placeholder={`Monto en ${pagadoEn}`} value={monto} onChange={(e) => setMonto(e.target.value)} /></label>
        </div>
        <div className="row">
          <label className="field grow"><span className="label">Fecha</span><input className="input" type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} /></label>
          {pagadoEn === "Bs" && <label className="field grow"><span className="label">Tasa BCV</span><input className="input" inputMode="decimal" value={tasa} onChange={(e) => setTasa(e.target.value)} /></label>}
        </div>
        {ok && pagadoEn === "Bs" && <p className="small muted" style={{ margin: 0 }}>Son {fmtUsd(r2(n(monto) / n(tasa)))}.</p>}
        {GASTOS_FUERA_DEL_CIERRE.includes(tipo) && <p className="small muted" style={{ margin: 0 }}>Este tipo de gasto no resta en el cierre: ya se cobra en el empaque de cada pieza.</p>}
        <button className="btn block lg" disabled={!ok || guardando}>{guardando ? "Guardando…" : "Guardar gasto"}</button>
      </form>
    </Sheet>
  );
}
