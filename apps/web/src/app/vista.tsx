"use client";
import {
  addDays, fechaCobro, fiadosDe, fmtBs, fmtCorta, fmtDiaMes, fmtLarga, fmtUsd, monday, nombreMes, nombreProducto,
  semanasDe, stockDe, sum, totalVenta,
} from "@navi/core";
import Link from "next/link";
import { useMemo } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { TopBar } from "@/components/TopBar";
import { Avatar, Estado, Hace, tonoDias, waLink } from "@/components/ui";
import { useStore } from "@/lib/store";
import { mensajeCobro, plural, saludo } from "@/lib/textos";

export default function Hoy() {
  const { datos, hoy } = useStore();
  const v = useMemo(() => {
    const semanas = semanasDe(datos, hoy);
    const estaSemana = semanas.find((s) => s.semana === monday(hoy));
    const ultimas8 = Array.from({ length: 8 }, (_, i) => addDays(monday(hoy), -7 * (7 - i))).map((lunes) => ({
      lunes,
      total: semanas.find((s) => s.semana === lunes)?.ventasCobradas || 0,
    }));
    const mes = hoy.slice(0, 7);
    const cobradoMes = sum(datos.ventas.filter((x) => fechaCobro(x)?.startsWith(mes)), totalVenta);
    const fiados = fiadosDe(datos, hoy);
    const stock = stockDe(datos).filter((s) => s.producto.activo);
    const ultimas = [...datos.ventas].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 6);
    return { semanas, estaSemana, ultimas8, cobradoMes, fiados, stock, ultimas };
  }, [datos, hoy]);

  const deben = sum(v.fiados, (f) => f.falta);
  const masVieja = Math.max(0, ...v.fiados.map((f) => f.dias));
  const piezas = sum(v.stock, (s) => Math.max(0, s.stock));
  const costoCasa = sum(v.stock, (s) => s.valor);
  const porReponer = v.stock.filter((s) => s.producto.activo && s.estado === "Reponer").length;
  const agotados = v.stock.filter((s) => s.producto.activo && s.estado === "Agotado").length;

  const todos = useMemo(() => {
    const t: { icon: IconName; tono: "bad" | "warn" | "ok"; titulo: string; sub: string; href: string }[] = [];
    const deudora = [...v.fiados].sort((a, b) => b.dias - a.dias || b.falta - a.falta)[0];
    if (deudora)
      t.push({ icon: "clock", tono: "bad", titulo: `Cobrarle a ${deudora.cliente}`, sub: `${fmtUsd(deudora.falta)}, lleva ${plural(deudora.dias, "día", "días")}`, href: `/fiados/${encodeURIComponent(deudora.cliente)}` });
    const agotado = v.stock.filter((s) => s.estado === "Agotado").sort((a, b) => b.vendidas - a.vendidas)[0];
    if (agotado)
      t.push({ icon: "alert", tono: "warn", titulo: `Reponer ${nombreProducto(agotado.producto)}`, sub: `Agotado. Se vendieron ${agotado.vendidas}`, href: "/stock?f=Agotado" });
    const pasada = addDays(monday(hoy), -7);
    const cerrada = datos.cierres.some((c) => c.semana === pasada && c.cerradoEl);
    t.push(
      cerrada
        ? { icon: "cal", tono: "ok", titulo: "Cerrar la semana", sub: fmtLarga(addDays(monday(hoy), 6)), href: "/cierre" }
        : { icon: "cal", tono: "ok", titulo: "Cerrar la semana pasada", sub: `Del ${fmtCorta(pasada)} al ${fmtCorta(addDays(pasada, 6))}`, href: `/cierre?s=${pasada}` },
    );
    return t;
  }, [v, hoy, datos.cierres]);

  const max = Math.max(20, ...v.ultimas8.map((w) => w.total));
  const tope = Math.ceil(max / 20) * 20;
  const nombre = (codigo: string) => {
    const p = datos.productos.find((x) => x.codigo === codigo);
    return p ? nombreProducto(p) : codigo;
  };

  return (
    <>
      <TopBar title={saludo()} sub="Así va Navi esta semana." />

      <div className="grid-4">
        <div className="card dark kpi">
          <div className="k-head">Cobrado esta semana</div>
          <div className="k-val num">{fmtUsd(v.estaSemana?.ventasCobradas || 0)}</div>
          <div className="k-sub">Ganancia {fmtUsd(v.estaSemana?.ganancia || 0)}</div>
        </div>
        <div className="card kpi">
          <div className="k-head"><Icon name="wallet" size={20} className="muted" />Cobrado en {nombreMes(hoy)}</div>
          <div className="k-val num">{fmtUsd(v.cobradoMes)}</div>
          <div className="k-sub">Ventas ya pagadas este mes</div>
        </div>
        <Link href="/fiados" className="card kpi">
          <div className="k-head"><Icon name="users" size={20} className="clay" />Te deben</div>
          <div className="k-val num">{fmtUsd(deben)}</div>
          <div className="k-sub">{v.fiados.length ? `${plural(v.fiados.length, "cliente", "clientes")}. La deuda más vieja, de hace ${plural(masVieja, "día", "días")}` : "Nadie te debe nada"}</div>
        </Link>
        <Link href="/stock" className="card kpi">
          <div className="k-head"><Icon name="package" size={20} className="gold-d" />En casa</div>
          <div className="k-val num">{plural(piezas, "pieza", "piezas")}</div>
          <div className="k-sub">{fmtUsd(costoCasa)} a costo. {porReponer} por reponer, {agotados} agotados</div>
        </Link>
      </div>

      <div className="grid-hoy mt16">
        <section className="card" style={{ padding: 24 }}>
          <h2 className="h2">Cobrado por semana</h2>
          <p className="small muted" style={{ margin: "4px 0 28px" }}>Últimas 8 semanas, según la fecha en que te pagaron</p>
          <div className="chart" role="img" aria-label="Cobrado por semana en las últimas 8 semanas">
            {[0, 0.33, 0.66, 1].map((f) => (
              <div key={f} className="gridline" style={{ bottom: `${f * 100}%` }}>
                <span>${Math.round(tope * f)}</span>
              </div>
            ))}
            {v.ultimas8.map((w, i) => (
              <div key={w.lunes} className={`col${i === 7 ? " now" : ""}`}>
                {w.total > 0 && <div className="colval num">{fmtUsd(w.total)}</div>}
                <div className="colbar" style={{ height: `${(w.total / tope) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="chart-x">
            {v.ultimas8.map((w, i) => (
              <span key={w.lunes} className={i === 7 ? "now" : ""}>{fmtCorta(w.lunes)}</span>
            ))}
          </div>
        </section>

        <section className="card" style={{ padding: 24 }}>
          <div className="card-head">
            <h2 className="h2">Para hoy</h2>
            <span className="small muted">{plural(todos.length, "pendiente", "pendientes")}</span>
          </div>
          {todos.map((t) => (
            <Link key={t.titulo} href={t.href} className="todo">
              <span className={`ib ${t.tono}`}><Icon name={t.icon} size={20} stroke={2} /></span>
              <span className="grow">
                <span className="bold" style={{ fontSize: 14, display: "block" }}>{t.titulo}</span>
                <span className="small muted">{t.sub}</span>
              </span>
              <Icon name="right" size={18} className="muted" />
            </Link>
          ))}
        </section>
      </div>

      <div className="grid-2 mt16">
        <section className="card" style={{ padding: 24 }}>
          <div className="card-head">
            <h2 className="h2">Últimas ventas</h2>
            <Link href="/ventas" className="link-gold">Ver todas</Link>
          </div>
          <table className="table">
            <thead>
              <tr><th>Fecha</th><th>Cliente</th><th>Pieza</th><th className="r">Total</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {v.ultimas.map((x) => (
                <tr key={x.id}>
                  <td className="muted">{fmtDiaMes(x.fecha)}</td>
                  <td className="bold">{x.cliente}</td>
                  <td className="ellipsis" style={{ maxWidth: 170 }}>{nombre(x.codigo)}</td>
                  <td className="r bold num">{fmtUsd(totalVenta(x))}</td>
                  <td><Estado e={x.estado} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card" style={{ padding: 24 }}>
          <div className="card-head">
            <h2 className="h2">Quién te debe</h2>
            <Link href="/fiados" className="link-gold">Ver fiados</Link>
          </div>
          {v.fiados.length === 0 && <div className="empty">Nadie te debe nada.</div>}
          {[...v.fiados].sort((a, b) => b.dias - a.dias).slice(0, 5).map((f) => (
            <div key={f.cliente} className="row" style={{ padding: "6px 0" }}>
              <Avatar nombre={f.cliente} tono={f.abonado > 0 ? "warn" : tonoDias(f.dias)} size="sm" />
              <Link href={`/fiados/${encodeURIComponent(f.cliente)}`} className="grow">
                <div className="bold" style={{ fontSize: 13 }}>{f.cliente}</div>
                <div className="tiny muted">{f.abonado > 0 ? `Abonó ${fmtUsd(f.abonado)} de ${fmtUsd(f.total)}` : plural(f.piezas, "pieza", "piezas")}</div>
              </Link>
              <Hace dias={f.dias} />
              <span className="xbold num" style={{ width: 70, textAlign: "right" }} title={fmtBs(f.falta * datos.ajustes.tasaHoy)}>{fmtUsd(f.falta)}</span>
              <a className="wa-btn" href={waLink(datos.clientes.find((c) => c.nombre === f.cliente)?.telefono ?? null, mensajeCobro(f, datos.ajustes.tasaHoy, datos.ajustes))} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${f.cliente}`} title={`Escribirle a ${f.cliente}`}>
                <Icon name="chat" size={18} stroke={2} />
              </a>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
