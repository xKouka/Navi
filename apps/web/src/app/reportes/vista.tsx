"use client";
import { addDays, fmtCorta, fmtSemanaCorta, fmtUsd, reporteDe, type FilaReporte } from "@navi/core";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { TopBar } from "@/components/TopBar";
import { Photo } from "@/components/ui";
import { useStore } from "@/lib/store";
import { plural } from "@/lib/textos";
import { nombreCategoria } from "@/lib/categorias";

const pct = (n: number) => `${Math.round(n * 100)}%`;

function rangos(hoy: string, primera: string): [string, string, string][] {
  const inicioMes = hoy.slice(0, 8) + "01";
  const finMesPasado = addDays(inicioMes, -1);
  return [
    ["Este mes", inicioMes, hoy],
    ["Mes pasado", finMesPasado.slice(0, 8) + "01", finMesPasado],
    ["Últimos 90 días", addDays(hoy, -89), hoy],
    ["Desde el inicio", primera, hoy],
  ];
}

/** Barras horizontales de una sola serie: el número va en la punta. */
function Barras({ filas, valor, etiqueta, foto, vacio }: {
  filas: FilaReporte[];
  valor: (f: FilaReporte) => number;
  etiqueta: (f: FilaReporte) => string;
  foto?: (f: FilaReporte) => React.ReactNode;
  vacio: string;
}) {
  const max = Math.max(0, ...filas.map(valor));
  if (!filas.length) return <div className="empty">{vacio}</div>;
  return (
    <div className="rep-barras">
      {filas.map((f) => {
        const v = valor(f);
        return (
          <div key={f.clave} className="rep-fila" title={`${f.nombre}: vendió ${fmtUsd(f.ventas)}, ganó ${fmtUsd(f.ganancia)} (${pct(f.margen)}), ${plural(f.piezas, "pieza", "piezas")}${f.devueltas ? `, ${f.devueltas} devueltas` : ""}`}>
            {foto?.(f)}
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="row between" style={{ gap: 8 }}>
                <span className="ellipsis" style={{ fontSize: 13, fontWeight: 600 }}>{f.nombre}</span>
                <span className="tiny muted" style={{ whiteSpace: "nowrap" }}>{etiqueta(f)}</span>
              </div>
              <div className="row" style={{ gap: 8, marginTop: 4 }}>
                <div className="rep-pista"><span style={{ width: `${max > 0 ? Math.max(2, (Math.max(0, v) / max) * 100) : 0}%` }} /></div>
                <span className="num bold" style={{ fontSize: 13, minWidth: 64, textAlign: "right" }}>{fmtUsd(v)}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Reportes() {
  const { datos, hoy } = useStore();
  const primera = useMemo(() => [...datos.ventas.map((v) => v.fecha)].sort()[0] ?? hoy, [datos.ventas, hoy]);
  const atajos = rangos(hoy, primera);
  const [desde, setDesde] = useState(atajos[0][1]);
  const [hasta, setHasta] = useState(atajos[0][2]);
  const r = useMemo(() => reporteDe(datos, desde, hasta), [datos, desde, hasta]);
  const prod = (codigo: string) => datos.productos.find((p) => p.codigo === codigo);
  const maxSemana = Math.max(0, ...r.semanas.map((s) => s.ventas));
  const iMax = r.semanas.findIndex((s) => s.ventas === maxSemana && maxSemana > 0);
  const capital = r.dormidos.reduce((s, d) => s + d.capital, 0);

  return (
    <>
      <TopBar title="Reportes" sub="Qué se vende, qué deja ganancia, quién compra y qué está parado." />

      <div className="row" style={{ flexWrap: "wrap", gap: 10 }}>
        <div className="chips" role="group" aria-label="Período">
          {atajos.map(([n, d, h]) => (
            <button key={n} className="chip" aria-pressed={desde === d && hasta === h} onClick={() => { setDesde(d); setHasta(h); }}>{n}</button>
          ))}
        </div>
        <span className="grow" />
        <div className="row rango" style={{ gap: 6 }}>
          <input className="input" type="date" value={desde} max={hasta} onChange={(e) => e.target.value && setDesde(e.target.value)} aria-label="Desde" />
          <span className="small muted">a</span>
          <input className="input" type="date" value={hasta} min={desde} max={hoy} onChange={(e) => e.target.value && setHasta(e.target.value)} aria-label="Hasta" />
        </div>
      </div>

      <div className="grid-4 mt16">
        <section className="card kpi dark">
          <div className="k-head"><Icon name="receipt" size={18} />Ventas</div>
          <div className="k-val num">{fmtUsd(r.ventas)}</div>
          <div className="k-sub">{plural(r.piezas, "pieza", "piezas")} del {fmtCorta(desde)} al {fmtCorta(hasta)}</div>
        </section>
        <section className="card kpi">
          <div className="k-head"><Icon name="wallet" size={18} />Ganancia</div>
          <div className="k-val num">{fmtUsd(r.ganancia)}</div>
          <div className="k-sub">Margen de {pct(r.margen)} después de lo que costaron las piezas</div>
        </section>
        <section className="card kpi">
          <div className="k-head"><Icon name="users" size={18} />Compras</div>
          <div className="k-val num">{r.compras}</div>
          <div className="k-sub">Ticket promedio {fmtUsd(r.ticket)} · {plural(r.clientes, "cliente", "clientes")}, {r.clientesNuevos} {r.clientesNuevos === 1 ? "nuevo" : "nuevos"}</div>
        </section>
        <section className="card kpi">
          <div className="k-head"><Icon name="undo" size={18} />Devoluciones</div>
          <div className="k-val num">{r.devueltas}</div>
          <div className="k-sub">{r.devueltas ? `${pct(r.tasaDevolucion)} de las piezas vendidas · ${fmtUsd(r.montoDevuelto)}` : "Ninguna en este período"}</div>
        </section>
      </div>

      <section className="card mt16" style={{ padding: 24 }}>
        <div className="row between">
          <h2 className="h3">Ventas por semana</h2>
          <span className="tiny muted">Pasa el mouse por una barra para ver la ganancia</span>
        </div>
        {r.semanas.length === 0 ? <div className="empty">Sin semanas en este período.</div> : (
          <div className="rep-cols mt16" style={{ gridTemplateColumns: `repeat(${r.semanas.length}, minmax(0, 1fr))` }}>
            {r.semanas.map((s, i) => {
              const alto = maxSemana > 0 ? (Math.max(0, s.ventas) / maxSemana) * 100 : 0;
              const etiquetar = i === iMax || i === r.semanas.length - 1;
              return (
                <div key={s.semana} className="rep-col" title={`Semana del ${fmtSemanaCorta(s.semana)}: vendió ${fmtUsd(s.ventas)}, ganó ${fmtUsd(s.ganancia)}`}>
                  <div className="rep-col-area">
                    {etiquetar && s.ventas > 0 && <span className="rep-col-val num" style={{ bottom: `calc(${alto}% + 4px)` }}>{fmtUsd(s.ventas)}</span>}
                    <span className="rep-col-bar" style={{ height: `${alto}%` }} />
                  </div>
                  <span className="tiny muted rep-col-lbl">{r.semanas.length > 14 && i % 2 ? "" : fmtSemanaCorta(s.semana)}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="rep-dos mt16">
        <section className="card" style={{ padding: 24 }}>
          <h2 className="h3">Lo que más ganancia deja</h2>
          <p className="tiny muted" style={{ margin: "4px 0 12px" }}>Ganancia de cada pieza en el período, ya restadas las devoluciones.</p>
          <Barras
            filas={r.productos.slice(0, 8)}
            valor={(f) => f.ganancia}
            etiqueta={(f) => `${plural(f.piezas, "pieza", "piezas")} · ${pct(f.margen)}${f.devueltas ? ` · ${f.devueltas} dev.` : ""}`}
            foto={(f) => { const p = prod(f.clave); return p ? <Photo p={p} size={36} radius={9} /> : null; }}
            vacio="No hubo ventas en este período."
          />
        </section>
        <section className="card" style={{ padding: 24 }}>
          <h2 className="h3">Por categoría</h2>
          <p className="tiny muted" style={{ margin: "4px 0 12px" }}>Ganancia por tipo de pieza.</p>
          <Barras filas={r.categorias.map((f) => ({ ...f, nombre: nombreCategoria(f.clave) }))} valor={(f) => f.ganancia} etiqueta={(f) => `${plural(f.piezas, "pieza", "piezas")} · vendió ${fmtUsd(f.ventas)}`} vacio="No hubo ventas en este período." />
        </section>
        <section className="card" style={{ padding: 24 }}>
          <h2 className="h3">Mejores clientes</h2>
          <p className="tiny muted" style={{ margin: "4px 0 12px" }}>Quién compró más en el período.</p>
          <Barras filas={r.clientesTop.slice(0, 8)} valor={(f) => f.ventas} etiqueta={(f) => plural(f.piezas, "pieza", "piezas")} vacio="No hubo ventas en este período." />
        </section>
        <section className="card" style={{ padding: 24 }}>
          <h2 className="h3">Por dónde llegan</h2>
          <p className="tiny muted" style={{ margin: "4px 0 12px" }}>Ventas según el canal anotado en cada venta.</p>
          <Barras filas={r.canales} valor={(f) => f.ventas} etiqueta={(f) => plural(f.piezas, "pieza", "piezas")} vacio="No hubo ventas en este período." />
        </section>
      </div>

      <section className="card mt16" style={{ padding: 24 }}>
        <div className="row between">
          <div>
            <h2 className="h3">Piezas paradas</h2>
            <p className="tiny muted" style={{ margin: "4px 0 0" }}>En casa y sin venderse hace 30 días o más (hasta el {fmtCorta(hasta)}). Buenas para una promo o un carrusel.</p>
          </div>
          <div className="right">
            <div className="bold num" style={{ fontSize: 18 }}>{fmtUsd(capital)}</div>
            <div className="tiny muted">de dinero parado a costo</div>
          </div>
        </div>
        {r.dormidos.length === 0 ? <div className="empty">Todo lo que hay en casa se vendió hace poco.</div> : (
          <table className="table mt16">
            <thead><tr><th>Pieza</th><th className="r">En casa</th><th className="r">Parado a costo</th><th className="r">Sin venderse</th></tr></thead>
            <tbody>
              {r.dormidos.slice(0, 12).map((d) => (
                <tr key={d.producto.codigo}>
                  <td><Link href="/stock" className="row" style={{ gap: 10 }}><Photo p={d.producto} size={32} radius={8} /><span className="bold">{d.producto.descripcion}</span><span className="tiny muted">{d.producto.codigo}</span></Link></td>
                  <td className="r num">{d.stock}</td>
                  <td className="r num bold">{fmtUsd(d.capital)}</td>
                  <td className="r small muted">{d.dias === null ? "Nunca se vendió" : `${d.dias} días`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {r.dormidos.length > 12 && <p className="tiny muted mt8">Y {plural(r.dormidos.length - 12, "pieza más", "piezas más")}.</p>}
      </section>
    </>
  );
}
