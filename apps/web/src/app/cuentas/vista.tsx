"use client";
import { fmtSemanaCorta, fmtUsd, nombreMes, repartoDe, semanasDe } from "@navi/core";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { TopBar } from "@/components/TopBar";
import { useStore } from "@/lib/store";

const pct = (n: number) => `${Math.round(n * 100)}%`;
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Cuentas() {
  const { datos, hoy } = useStore();
  const a = datos.ajustes;
  const semanas = useMemo(() => semanasDe(datos, hoy), [datos, hoy]);
  const meses = useMemo(() => [...new Set(semanas.map((s) => s.semana.slice(0, 7)))].sort().reverse(), [semanas]);
  const [periodo, setPeriodo] = useState<string>(() => (meses.includes(hoy.slice(0, 7)) ? hoy.slice(0, 7) : "todo"));
  const ss = useMemo(() => semanas.filter((s) => periodo === "todo" || s.semana.startsWith(periodo)).reverse(), [semanas, periodo]);
  const r = repartoDe(ss, a.personas);
  const nombrePeriodo = periodo === "todo" ? "desde el inicio" : `en ${nombreMes(periodo + "-01")}`;
  const queda = Math.round((r.reponer - r.compras) * 100) / 100;

  const cuentas: { t: string; sub: string; v: number; col: string; nota: string }[] = [
    { t: "Crecimiento", sub: `${pct(a.crec)} de la ganancia`, v: r.crecimiento, col: "var(--gold)", nota: "Para más mercancía nueva, publicidad y cosas que hagan crecer a Navi." },
    { t: "Sueldo", sub: `${pct(a.sueldo)} entre ${a.personas}`, v: r.sueldo, col: "var(--gold-l)", nota: `${fmtUsd(r.sueldoCadaUno)} para cada uno.` },
    { t: "Colchón", sub: `${pct(a.colchon)} de la ganancia`, v: r.colchon, col: "var(--sage)", nota: "Ahorro para imprevistos. No se toca." },
  ];

  return (
    <>
      <TopBar title="Cuentas" sub="Así se reparte el dinero: primero se aparta lo que costó lo vendido para reponer, y la ganancia va 50/30/20." />

      <div className="chips" role="group" aria-label="Período">
        {meses.map((m) => (
          <button key={m} className="chip" aria-pressed={periodo === m} onClick={() => setPeriodo(m)}>{mayus(nombreMes(m + "-01"))} {m.slice(0, 4)}</button>
        ))}
        <button className="chip" aria-pressed={periodo === "todo"} onClick={() => setPeriodo("todo")}>Desde el inicio</button>
      </div>

      <div className="cuentas-top mt16">
        <section className="card dark" style={{ padding: 24 }}>
          <div className="small" style={{ color: "var(--on-olive)", fontWeight: 600 }}>Ganancia para repartir {nombrePeriodo}</div>
          <div className="num xbold" style={{ fontSize: 40, marginTop: 6 }}>{fmtUsd(r.repartible)}</div>
          <div className="cuenta mt12">
            <div><span>Cobrado</span><span className="num">{fmtUsd(r.cobrado)}</span></div>
            <div><span>− Costo de lo vendido (va a reponer)</span><span className="num">{fmtUsd(r.costoVendido)}</span></div>
            <div><span>− Gastos</span><span className="num">{fmtUsd(r.gastos)}</span></div>
            {r.perdidaCambio > 0 && <div><span>− Pérdida por cambio</span><span className="num">{fmtUsd(r.perdidaCambio)}</span></div>}
          </div>
          {r.conPerdida > 0 && (
            <p className="tiny" style={{ color: "var(--on-olive)", margin: "12px 0 0", lineHeight: 1.5 }}>
              {r.conPerdida === 1 ? "1 semana tuvo" : `${r.conPerdida} semanas tuvieron`} pérdida ({fmtUsd(r.ganancia - r.repartible)}) y no repartieron nada. Por eso la ganancia neta es {fmtUsd(r.ganancia)}.
            </p>
          )}
          {r.repartible > 0 && (
            <div className="segbar mt16" style={{ height: 14 }} aria-hidden="true">
              <span style={{ flex: a.crec, background: "var(--gold)", borderRadius: 7 }} />
              <span style={{ flex: a.sueldo, background: "var(--gold-l)", borderRadius: 7 }} />
              <span style={{ flex: a.colchon, background: "var(--sage)", borderRadius: 7 }} />
            </div>
          )}
        </section>

        <section className="card" style={{ padding: 24 }}>
          <div className="row" style={{ gap: 10 }}>
            <span className="cta-ico"><Icon name="package" size={20} stroke={2} /></span>
            <div className="grow">
              <div className="bold" style={{ fontSize: 15 }}>Reponer mercancía</div>
              <div className="tiny muted">Lo que costó lo vendido. Se aparta antes de repartir.</div>
            </div>
          </div>
          <div className="num xbold" style={{ fontSize: 32, marginTop: 14 }}>{fmtUsd(r.reponer)}</div>
          <div className="cuenta claro mt12">
            <div><span>Apartado para reponer</span><span className="num">{fmtUsd(r.reponer)}</span></div>
            <div><span>− Pedidos pagados</span><span className="num">{fmtUsd(r.compras)}</span></div>
            <div className="tot"><span>{queda >= 0 ? "Queda para el próximo pedido" : "Los pedidos costaron de más"}</span><span className={`num${queda < 0 ? " clay" : ""}`}>{fmtUsd(Math.abs(queda))}</span></div>
          </div>
          {queda < 0 && <p className="tiny muted" style={{ margin: "10px 0 0", lineHeight: 1.5 }}>Compraste más de lo que se ha vendido: esa diferencia es mercancía que todavía tienes en casa.</p>}
        </section>
      </div>

      <div className="grid-3 mt16">
        {cuentas.map((c) => (
          <section key={c.t} className="card cuenta-card" style={{ padding: 22 }}>
            <div className="row between">
              <div className="row" style={{ gap: 8 }}>
                <span style={{ width: 12, height: 12, borderRadius: 6, background: c.col }} />
                <span className="bold" style={{ fontSize: 15 }}>{c.t}</span>
              </div>
              <span className="pill md">{c.sub}</span>
            </div>
            <div className="num xbold" style={{ fontSize: 32, marginTop: 12 }}>{fmtUsd(c.v)}</div>
            <p className="small muted" style={{ margin: "6px 0 0", lineHeight: 1.45 }}>{c.nota}</p>
          </section>
        ))}
      </div>

      <section className="card mt16" style={{ padding: 24 }}>
        <div className="row between">
          <h2 className="h2">Semana por semana</h2>
          <span className="small muted">{ss.length} {ss.length === 1 ? "semana" : "semanas"} · el reparto se hace al cerrar cada semana</span>
        </div>
        <table className="table mt12">
          <thead>
            <tr>
              <th>Semana</th><th className="r">Cobrado</th><th className="r">Ganancia</th><th className="r">Reponer</th>
              <th className="r">Crecimiento {pct(a.crec)}</th><th className="r">Sueldo c/u</th><th className="r">Colchón {pct(a.colchon)}</th><th>Cierre</th>
            </tr>
          </thead>
          <tbody>
            {ss.map((s) => (
              <tr key={s.semana}>
                <td className="bold">{fmtSemanaCorta(s.semana)}</td>
                <td className="r num">{fmtUsd(s.ventasCobradas)}</td>
                <td className={`r num bold${s.ganancia < 0 ? " clay" : ""}`}>{fmtUsd(s.ganancia)}</td>
                <td className="r num">{fmtUsd(s.reponer)}</td>
                <td className="r num">{s.ganancia > 0 ? fmtUsd(s.crecimiento) : <span className="muted">—</span>}</td>
                <td className="r num">{s.ganancia > 0 ? fmtUsd(s.sueldoCadaUno) : <span className="muted">—</span>}</td>
                <td className="r num">{s.ganancia > 0 ? fmtUsd(s.colchon) : <span className="muted">—</span>}</td>
                <td>{s.cierre?.cerradoEl ? <span className="pill md ok"><Icon name="okc" size={12} stroke={2.2} />Cerrada</span> : <span className="pill md">Abierta</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {ss.length === 0 && <div className="empty">No hay movimientos en este período.</div>}
      </section>
    </>
  );
}
