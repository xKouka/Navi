"use client";
import { compraDe, costoVenta, devolviblesDe, devueltasDe, fmtBs, fmtDiaMes, fmtUsd, nombreProducto, sum, totalBsVenta, totalVenta, type Venta } from "@navi/core";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Paginador, usePaginas } from "@/components/Paginas";
import { TopBar } from "@/components/TopBar";
import { Estado, Sheet } from "@/components/ui";
import { useStore } from "@/lib/store";
import { usePermiso } from "@/lib/acceso";
import { plural } from "@/lib/textos";
import { Select } from "@/components/Select";
import { DevolucionSheet } from "@/components/DevolucionSheet";
import { ResumenSheet } from "@/components/ResumenSheet";
import { CapturaSheet } from "@/components/Comprobante";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

export default function Ventas() {
  const { datos } = useStore();
  const puedeVender = usePermiso("vender").editar;
  const puedeBorrar = usePermiso("ventas").editar;
  const puedeDevolver = puedeBorrar || puedeVender;
  const [devolver, setDevolver] = useState<Venta | null>(null);
  const [resumen, setResumen] = useState<Venta[] | null>(null);
  const [captura, setCaptura] = useState<{ ref: string; titulo: string } | null>(null);
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("c") || "");
  const [estado, setEstado] = useState<"" | "Pagado" | "Fiado" | "Devoluciones">("");
  const [mes, setMes] = useState("");
  const [borrar, setBorrar] = useState<Venta | null>(null);
  const meses = useMemo(() => [...new Set(datos.ventas.map((v) => v.fecha.slice(0, 7)))].sort().reverse(), [datos.ventas]);
  const nombre = (c: string) => {
    const p = datos.productos.find((x) => x.codigo === c);
    return p ? nombreProducto(p) : c;
  };
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return [...datos.ventas]
      .filter((v) => (!estado || (estado === "Devoluciones" ? v.cantidad < 0 : v.estado === estado)) && (!mes || v.fecha.startsWith(mes)))
      .filter((v) => !t || `${v.cliente} ${nombre(v.codigo)} ${v.codigo}`.toLowerCase().includes(t))
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, q, estado, mes]);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const pags = usePaginas(lista, tbodyRef, `${q}|${estado}|${mes}`, { tabla: true, reserva: 140, minFilas: 8 });

  return (
    <>
      <TopBar title="Ventas" sub="Todas las ventas, una fila por pieza. Desde aquí se anotan devoluciones y cambios." >
        {puedeVender && <Link href="/vender" className="btn sm gold" style={{ marginTop: 2 }}><Icon name="plus" size={16} stroke={2.4} />Nueva venta</Link>}
      </TopBar>
      <section className="card" style={{ padding: 24 }}>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <div className="input-wrap" style={{ width: 260 }}>
            <Icon name="search" size={18} />
            <input className="input search" style={{ height: 40, fontSize: 13 }} placeholder="Cliente o pieza" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
          </div>
          <div className="segmented" style={{ width: 400 }}>
            {(["", "Pagado", "Fiado", "Devoluciones"] as const).map((e) => (
              <button key={e} aria-pressed={estado === e} onClick={() => setEstado(e)}>{e || "Todas"}</button>
            ))}
          </div>
          <Select sm style={{ width: 180 }} value={mes} onChange={setMes} ariaLabel="Mes" options={[{ value: "", label: "Todos los meses" }, ...meses.map((m) => ({ value: m, label: `${MESES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}` }))]} />
          <span className="grow" />
          <span className="small muted">{plural(lista.length, "fila", "filas")} · <b className="num" style={{ color: "var(--olive)" }}>{fmtUsd(sum(lista, totalVenta))}</b> · ganancia <b className="num" style={{ color: "var(--olive)" }}>{fmtUsd(sum(lista, totalVenta) - sum(lista, costoVenta))}</b></span>
        </div>
        <table className="table mt16">
          <thead>
            <tr><th>Fecha</th><th>Cliente</th><th>Pieza</th><th className="r">Cant.</th><th className="r">Total</th><th>Método</th><th className="r">En Bs</th><th>Estado</th><th>Cobrado</th><th /></tr>
          </thead>
          <tbody ref={tbodyRef}>
            {pags.visibles.map((v) => {
              const dev = v.cantidad < 0;
              const devueltas = dev ? 0 : devueltasDe(datos.ventas, v.id);
              return (
                <tr key={v.id} className={dev ? "fila-dev" : undefined}>
                  <td className="muted">{fmtDiaMes(v.fecha)}</td>
                  <td className="bold"><Link href={`/fiados/${encodeURIComponent(v.cliente)}`}>{v.cliente}</Link></td>
                  <td>
                    {nombre(v.codigo)}
                    {dev && <span className="pill dev" style={{ marginLeft: 8 }}><Icon name="undo" size={12} stroke={2.2} />{v.notas.startsWith("Cambio") ? "Cambio" : "Devolución"}</span>}
                    {devueltas > 0 && <div className="tiny clay">Devolvió {devueltas}</div>}
                  </td>
                  <td className="r num">{v.cantidad}</td>
                  <td className="r bold num">{fmtUsd(totalVenta(v))}</td>
                  <td className="small muted">{v.metodo ?? ""}</td>
                  <td className="r small num">{totalBsVenta(v) ? fmtBs(totalBsVenta(v)) : ""}</td>
                  <td><Estado e={v.estado} /></td>
                  <td className="small muted">{v.estado === "Pagado" ? fmtDiaMes(v.cobradoEl || v.fecha) : ""}</td>
                  <td className="r">
                    <div className="row" style={{ gap: 4, justifyContent: "flex-end" }}>
                      {v.comprobante && (
                        <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setCaptura({ ref: v.comprobante!, titulo: `Pago de ${v.cliente}, ${fmtDiaMes(v.cobradoEl || v.fecha)}` })} aria-label="Ver captura del pago" title="Ver captura del pago"><Icon name="imagen" size={16} /></button>
                      )}
                      <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setResumen(compraDe(datos.ventas, v))} aria-label="Mandar resumen por WhatsApp" title="Mandar resumen por WhatsApp"><Icon name="chat" size={16} /></button>
                      {puedeDevolver && !dev && devolviblesDe(datos.ventas, v) > 0 && (
                        <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setDevolver(v)} aria-label="Devolución o cambio" title="Devolución o cambio"><Icon name="undo" size={16} /></button>
                      )}
                      {puedeBorrar && <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setBorrar(v)} aria-label="Borrar venta" title="Borrar"><Icon name="trash" size={16} /></button>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Paginador pagina={pags.pagina} total={pags.total} porPagina={pags.porPagina} cantidad={lista.length} irA={pags.irA} nombre={["fila", "filas"]} />
        {lista.length === 0 && <div className="empty">No hay ventas con este filtro.</div>}
      </section>
      {devolver && <DevolucionSheet venta={devolver} onClose={() => setDevolver(null)} onHecho={(filas) => { setDevolver(null); setResumen(filas); }} />}
      {captura && <CapturaSheet refCaptura={captura.ref} titulo={captura.titulo} onClose={() => setCaptura(null)} />}
      {resumen && <ResumenSheet filas={resumen} onClose={() => setResumen(null)} />}
      {borrar && <BorrarVenta v={borrar} nombre={nombre(borrar.codigo)} onClose={() => setBorrar(null)} />}
    </>
  );
}

function BorrarVenta({ v, nombre, onClose }: { v: Venta; nombre: string; onClose: () => void }) {
  const { borrar, aviso } = useStore();
  return (
    <Sheet title="¿Borrar esta venta?" onClose={onClose}>
      <p style={{ marginTop: 0 }}>{v.cliente}, {nombre}{v.cantidad > 1 ? ` × ${v.cantidad}` : ""}, {fmtUsd(totalVenta(v))} del {fmtDiaMes(v.fecha)}.</p>
      <p className="small muted">La pieza vuelve al stock{v.cantidad > 0 ? " y se borran también sus devoluciones" : ""}. No se puede deshacer. Si la cliente devolvió la pieza, mejor usa «Devolución o cambio».</p>
      <div className="row mt16">
        <button className="btn light grow" onClick={onClose}>Cancelar</button>
        <button className="btn grow" style={{ background: "var(--clay)" }} onClick={async () => { await borrar("ventas", v.id); aviso("Venta borrada"); onClose(); }}>Borrar</button>
      </div>
    </Sheet>
  );
}
