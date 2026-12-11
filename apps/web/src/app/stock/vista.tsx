"use client";
import { fmtUsd, nombreProducto, stockDe, sum, type EstadoStock, type Producto } from "@navi/core";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Paginador, usePaginas } from "@/components/Paginas";
import { ProductoSheet } from "@/components/ProductoSheet";
import { TopBar } from "@/components/TopBar";
import { Estado, Photo } from "@/components/ui";
import { CATEGORIAS, nombreCategoria } from "@/lib/categorias";
import { useStore } from "@/lib/store";
import { usePermiso } from "@/lib/acceso";
import { plural } from "@/lib/textos";
import { Select } from "@/components/Select";

export default function Stock() {
  const { datos } = useStore();
  const puedeEditar = usePermiso("stock").editar;
  const puedePedir = usePermiso("compras").editar;
  const sp = useSearchParams();
  const [filtro, setFiltro] = useState<EstadoStock | "Todos">((sp.get("f") as EstadoStock) || "Todos");
  const [cat, setCat] = useState("");
  const [q, setQ] = useState(sp.get("q") || "");
  const [editar, setEditar] = useState<Producto | null | "nuevo">(null);
  const [ocultos, setOcultos] = useState(false);

  const todos = useMemo(() => stockDe(datos), [datos]);
  const activos = todos.filter((s) => s.producto.activo);
  const cuenta = (e: EstadoStock) => activos.filter((s) => s.estado === e).length;
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return todos
      .filter((s) => (ocultos ? !s.producto.activo : s.producto.activo))
      .filter((s) => filtro === "Todos" || s.estado === filtro)
      .filter((s) => !cat || s.producto.categoria === cat)
      .filter((s) => !t || `${s.producto.codigo} ${nombreProducto(s.producto)}`.toLowerCase().includes(t));
  }, [todos, filtro, cat, q, ocultos]);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const pags = usePaginas(lista, tbodyRef, `${q}|${filtro}|${cat}|${ocultos}`, { tabla: true, reserva: 180, minFilas: 8 });
  const faltan = activos.filter((s) => s.estado !== "OK");

  return (
    <>
      <TopBar title="Stock" sub="Lo que tienes en casa y lo que hay que reponer." />
      <div className="stock-top">
        <div className="tile" style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
          <Icon name="package" size={20} stroke={2} />
          <div className="v num">{sum(activos, (s) => Math.max(0, s.stock))}</div>
          <div className="l">piezas en casa</div>
          <div className="s num">{fmtUsd(sum(activos, (s) => s.valor))} a costo</div>
        </div>
        <button className="tile" style={{ background: "var(--gold-t)", color: "var(--gold-d)", textAlign: "left" }} onClick={() => setFiltro("Reponer")}>
          <Icon name="alert" size={20} stroke={2} />
          <div className="v num">{cuenta("Reponer")}</div>
          <div className="l">modelos por reponer</div>
          <div className="s">Quedan pocas piezas</div>
        </button>
        <button className="tile" style={{ background: "var(--clay-t)", color: "var(--clay)", textAlign: "left" }} onClick={() => setFiltro("Agotado")}>
          <Icon name="xc" size={20} stroke={2} />
          <div className="v num">{cuenta("Agotado")}</div>
          <div className="l">modelos agotados</div>
          <div className="s">Se vendieron todos</div>
        </button>
        <Link href={puedePedir ? "/compras/nuevo?reponer=1" : "#"} className="pedido" aria-disabled={!puedePedir} style={puedePedir ? undefined : { pointerEvents: "none", opacity: 0.55 }}>
          <Icon name="truck" size={26} stroke={2} className="gold-d" />
          <span className="go"><Icon name="right" size={22} stroke={2.2} /></span>
          <div className="bold" style={{ fontSize: 15, marginTop: 14 }}>Armar pedido para {datos.proveedores[0]?.nombre.replace(/, C\. A\.$/, "") ?? "el proveedor"}</div>
          <div className="small" style={{ color: "var(--on-olive)", marginTop: 4 }}>{plural(faltan.length, "modelo", "modelos")} con 1 pieza o ninguna</div>
        </Link>
      </div>

      <section className="card mt16" style={{ padding: 24 }}>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <div className="segmented" style={{ width: 440 }}>
            {(["Todos", "Reponer", "Agotado", "OK"] as const).map((e) => (
              <button key={e} aria-pressed={filtro === e} onClick={() => setFiltro(e)}>
                {e === "Agotado" ? "Agotados" : e} {e === "Todos" ? activos.length : cuenta(e)}
              </button>
            ))}
          </div>
          <Select sm style={{ width: 200 }} value={cat} onChange={setCat} ariaLabel="Categoría" options={[{ value: "", label: "Todas las categorías" }, ...CATEGORIAS.map(([k, l]) => ({ value: k, label: l, hint: String(datos.productos.filter((p) => p.categoria === k).length) }))]} />
          <div className="input-wrap" style={{ width: 220 }}>
            <Icon name="search" size={18} />
            <input className="input search" style={{ height: 40, fontSize: 13 }} placeholder="Buscar pieza" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar pieza" />
          </div>
          <span className="grow" />
          {puedeEditar && <button className="btn sm" onClick={() => setEditar("nuevo")}><Icon name="plus" size={16} stroke={2.4} /> Producto</button>}
        </div>

        <table className="table mt16">
          <thead>
            <tr>
              <th>Pieza</th><th>Código</th><th>Categoría</th><th className="r">Costo</th><th className="r">Precio</th>
              <th className="r">Vendidas</th><th className="r">En casa</th><th>Estado</th>
            </tr>
          </thead>
          <tbody ref={tbodyRef}>
            {pags.visibles.map((s) => (
              <tr key={s.producto.codigo} onClick={puedeEditar ? () => setEditar(s.producto) : undefined} style={puedeEditar ? { cursor: "pointer" } : undefined} title={puedeEditar ? "Editar" : undefined}>
                <td>
                  <div className="row">
                    <Photo p={s.producto} size={44} radius={10} dim={s.stock <= 0} />
                    <span className="bold" style={{ fontSize: 14 }}>{nombreProducto(s.producto)}</span>
                  </div>
                </td>
                <td className="muted small">{s.producto.codigo}</td>
                <td>{nombreCategoria(s.producto.categoria)}</td>
                <td className="r muted num">{fmtUsd(s.producto.costo)}</td>
                <td className="r bold num">{fmtUsd(s.producto.precio)}</td>
                <td className="r num">{s.vendidas}</td>
                <td className="r xbold num" style={{ fontSize: 18, color: s.stock <= 0 ? "var(--clay)" : undefined }}>
                  {s.stock}
                  {s.enCamino > 0 && <div className="tiny gold-d" style={{ fontWeight: 600 }}>+{s.enCamino} en camino</div>}
                </td>
                <td><Estado e={s.estado} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <Paginador pagina={pags.pagina} total={pags.total} porPagina={pags.porPagina} cantidad={lista.length} irA={pags.irA} nombre={["pieza", "piezas"]} />
        {lista.length === 0 && <div className="empty">No hay piezas con este filtro.</div>}
        <button className="link-gold mt16" onClick={() => setOcultos(!ocultos)}>{ocultos ? "Ver el catálogo" : "Ver productos ocultos"}</button>
      </section>
      {editar && <ProductoSheet producto={editar === "nuevo" ? null : editar} onClose={() => setEditar(null)} />}
    </>
  );
}
