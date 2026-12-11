"use client";
import { clientasDe, fmtCorta, fmtUsd, type FichaClienta } from "@navi/core";
import { useMemo, useRef, useState } from "react";
import { ClientaSheet } from "@/components/ClientaSheet";
import { Icon } from "@/components/Icon";
import { Paginador, usePaginas } from "@/components/Paginas";
import { TopBar } from "@/components/TopBar";
import { Avatar } from "@/components/ui";
import { useStore } from "@/lib/store";
import { usePermiso } from "@/lib/acceso";

type Filtro = "todas" | "deben" | "dormidas" | "cumple";
const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export default function Clientes() {
  const { datos, hoy } = useStore();
  const puedeEditar = usePermiso("clientes").editar;
  const todas = useMemo(() => clientasDe(datos, hoy), [datos, hoy]);
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [abierta, setAbierta] = useState<FichaClienta | null | "nueva">(null);
  const mesHoy = hoy.slice(5, 7);

  const cuenta = {
    deben: todas.filter((c) => c.debe > 0).length,
    dormidas: todas.filter((c) => (c.sinComprar ?? 0) > 30).length,
    cumple: todas.filter((c) => c.cliente.cumple?.startsWith(mesHoy)).length,
  };
  const lista = useMemo(() => {
    const t = sinTildes(q.trim());
    return todas
      .filter((c) =>
        filtro === "deben" ? c.debe > 0 : filtro === "dormidas" ? (c.sinComprar ?? 0) > 30 : filtro === "cumple" ? !!c.cliente.cumple?.startsWith(mesHoy) : true,
      )
      .filter((c) => !t || sinTildes(`${c.cliente.nombre} ${c.cliente.telefono ?? ""} ${c.cliente.instagram ?? ""} ${c.cliente.zona ?? ""}`).includes(t));
  }, [todas, q, filtro, mesHoy]);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const pags = usePaginas(lista, tbodyRef, `${q}|${filtro}`, { tabla: true, reserva: 140, minFilas: 8 });

  const mes = hoy.slice(0, 7);
  const compraronMes = todas.filter((c) => c.ultima?.startsWith(mes)).length;
  const nuevasMes = todas.filter((c) => c.primera?.startsWith(mes)).length;
  const repiten = todas.filter((c) => c.compras > 1).length;
  const mejor = [...todas].sort((a, b) => b.gastado - a.gastado)[0];

  return (
    <>
      <TopBar title="Clientes" sub="Tu registro de clientes: contacto, lo que han comprado y lo que deben.">
        {puedeEditar && <button className="btn sm" style={{ marginTop: 2 }} onClick={() => setAbierta("nueva")}><Icon name="plus" size={16} stroke={2.4} />Nuevo cliente</button>}
      </TopBar>

      <div className="grid-4">
        <div className="card kpi">
          <div className="k-head"><Icon name="users" size={18} stroke={2} />Clientes</div>
          <div className="k-val num">{todas.length}</div>
          <div className="k-sub">{repiten} han comprado más de una vez</div>
        </div>
        <div className="card kpi">
          <div className="k-head"><Icon name="receipt" size={18} stroke={2} />Compraron este mes</div>
          <div className="k-val num">{compraronMes}</div>
          <div className="k-sub">{nuevasMes === 1 ? "1 es nuevo" : `${nuevasMes} son nuevos`}</div>
        </div>
        <div className="card kpi">
          <div className="k-head"><Icon name="clock" size={18} stroke={2} />Sin comprar hace 30 días</div>
          <div className="k-val num">{cuenta.dormidas}</div>
          <div className="k-sub">Buenas para escribirles con lo nuevo</div>
        </div>
        <div className="card kpi dark">
          <div className="k-head"><Icon name="star" size={18} stroke={2} />Mejor cliente</div>
          <div className="k-val" style={{ fontSize: 26 }}>{mejor?.cliente.nombre ?? "—"}</div>
          <div className="k-sub" style={{ color: "var(--on-olive)" }}>{mejor ? `${fmtUsd(mejor.gastado)} en ${mejor.piezas} piezas` : ""}</div>
        </div>
      </div>

      <section className="card mt16" style={{ padding: 24 }}>
        <div className="row" style={{ flexWrap: "wrap", gap: 10 }}>
          <div className="input-wrap" style={{ width: 280 }}>
            <Icon name="search" size={18} />
            <input className="input search" style={{ height: 40, fontSize: 13 }} placeholder="Nombre, teléfono, Instagram…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" />
          </div>
          <div className="chips" role="group" aria-label="Filtro">
            {([
              ["todas", `Todos ${todas.length}`],
              ["deben", `Deben ${cuenta.deben}`],
              ["dormidas", `Sin comprar 30+ días ${cuenta.dormidas}`],
              ["cumple", `Cumplen en ${MESES_LARGOS[Number(mesHoy) - 1]} ${cuenta.cumple}`],
            ] as const).map(([k, l]) => (
              <button key={k} className="chip" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{l}</button>
            ))}
          </div>
        </div>
        <table className="table mt16">
          <thead>
            <tr><th>Cliente</th><th>WhatsApp</th><th>Instagram</th><th>Zona</th><th className="r">Compras</th><th className="r">Piezas</th><th className="r">Ha gastado</th><th className="r">Debe</th><th>Última compra</th></tr>
          </thead>
          <tbody ref={tbodyRef}>
            {pags.visibles.map((c) => (
              <tr key={c.cliente.nombre} onClick={() => setAbierta(c)} style={{ cursor: "pointer" }} title="Ver y editar">
                <td>
                  <div className="row" style={{ gap: 10 }}>
                    <Avatar nombre={c.cliente.nombre} tono={c.debe > 0 ? "warn" : "ok"} size="sm" />
                    <span className="bold">{c.cliente.nombre}</span>
                    {c.cliente.cumple?.startsWith(mesHoy) && <span className="pill md" title="Cumple este mes">🎂 {Number(c.cliente.cumple.slice(3))}</span>}
                  </div>
                </td>
                <td className="small">{c.cliente.telefono ?? <span className="muted">—</span>}</td>
                <td className="small">{c.cliente.instagram ? `@${c.cliente.instagram}` : <span className="muted">—</span>}</td>
                <td className="small">{c.cliente.zona ?? <span className="muted">—</span>}</td>
                <td className="r num">{c.compras}</td>
                <td className="r num">{c.piezas}</td>
                <td className="r num bold">{fmtUsd(c.gastado)}</td>
                <td className={`r num${c.debe > 0 ? " clay bold" : " muted"}`}>{c.debe > 0 ? fmtUsd(c.debe) : "—"}</td>
                <td className="small muted">{c.ultima ? `${fmtCorta(c.ultima)}${c.sinComprar != null && c.sinComprar > 30 ? ` · hace ${c.sinComprar} días` : ""}` : "Todavía no compra"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Paginador pagina={pags.pagina} total={pags.total} porPagina={pags.porPagina} cantidad={lista.length} irA={pags.irA} nombre={["cliente", "clientes"]} />
        {lista.length === 0 && <div className="empty">{q ? `No encontré a «${q}».` : "No hay clientes con este filtro."}</div>}
      </section>

      {abierta && <ClientaSheet ficha={abierta === "nueva" ? null : abierta} onClose={() => setAbierta(null)} />}
    </>
  );
}
