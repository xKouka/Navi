"use client";
import {
  fmtBs, fmtCorta, fmtNum, fmtUsd, nombreProducto, r2, stockDe, sum, type Moneda, type Producto, parseMonto } from "@navi/core";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIAS } from "@/lib/categorias";
import { useStore } from "@/lib/store";
import { plural } from "@/lib/textos";
import { Icon } from "./Icon";
import { Paginador, usePaginas } from "./Paginas";
import { ProductoSheet } from "./ProductoSheet";
import { Photo, Sheet, Switch, waLink } from "./ui";
import { Select } from "@/components/Select";

interface Linea { codigo: string; cantidad: number; costo: string }
const aNum = (s: string) => parseMonto(s);

/** Crear o editar un pedido grande al proveedor: catálogo a la izquierda, el pedido a la derecha. */
export function PedidoEditor({ id }: { id?: string }) {
  const { datos, hoy, guardarPedido, recibirPedido, borrarPedido, aviso } = useStore();
  const router = useRouter();
  const sp = useSearchParams();
  const existente = id ? datos.pedidos.find((p) => p.id === id) : undefined;
  const stock = useMemo(() => new Map(stockDe(datos).map((s) => [s.producto.codigo, s])), [datos]);

  const [lineas, setLineas] = useState<Linea[]>(() => {
    if (existente)
      return datos.compras.filter((c) => c.pedido === existente.id).map((c) => ({ codigo: c.codigo, cantidad: c.cantidad, costo: String(c.costo) }));
    if (sp.get("reponer"))
      return [...stock.values()]
        .filter((s) => s.producto.activo && s.estado !== "OK" && s.enCamino === 0)
        .map((s) => ({ codigo: s.producto.codigo, cantidad: Math.max(1, 2 - Math.max(0, s.stock)), costo: String(s.producto.costo) }));
    return [];
  });
  const [proveedor, setProveedor] = useState(existente?.proveedor ?? datos.proveedores[0]?.nombre ?? "");
  const [fecha, setFecha] = useState(existente?.fecha ?? hoy);
  const [pagadoEn, setPagadoEn] = useState<Moneda>(existente?.pagadoEn ?? "Bs");
  const [tasa, setTasa] = useState(String(existente?.tasa ?? datos.ajustes.tasaHoy ?? ""));
  const envioAntes = existente?.gastoEnvio ? datos.gastos.find((g) => g.id === existente.gastoEnvio) : null;
  const [envio, setEnvio] = useState(envioAntes ? String(envioAntes.pagadoEn === "Bs" && envioAntes.tasa ? r2(envioAntes.monto / envioAntes.tasa) : envioAntes.monto) : "");
  const [llego, setLlego] = useState(!!existente?.recibidoEl);
  const [actualizar, setActualizar] = useState(true);
  const notas = existente?.notas ?? "";
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(sp.get("reponer") ? "reponer" : null);
  const [nuevoProd, setNuevoProd] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return datos.productos
      .filter((p) => p.activo || lineas.some((l) => l.codigo === p.codigo))
      .filter((p) => cat === null || (cat === "reponer" ? stock.get(p.codigo)!.estado !== "OK" : p.categoria === cat))
      .filter((p) => !t || `${p.codigo} ${nombreProducto(p)}`.toLowerCase().includes(t));
  }, [datos.productos, q, cat, stock, lineas]);
  const gridRef = useRef<HTMLDivElement>(null);
  const pags = usePaginas(lista, gridRef, `${q}|${cat}`);

  const listaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listaRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lineas.length]);

  const cant = (codigo: string) => lineas.find((l) => l.codigo === codigo)?.cantidad || 0;
  const poner = (p: Producto, n: number) =>
    setLineas((xs) =>
      n <= 0
        ? xs.filter((l) => l.codigo !== p.codigo)
        : xs.some((l) => l.codigo === p.codigo)
          ? xs.map((l) => (l.codigo === p.codigo ? { ...l, cantidad: n } : l))
          : [...xs, { codigo: p.codigo, cantidad: n, costo: String(p.costo) }],
    );
  const setCosto = (codigo: string, costo: string) => setLineas((xs) => xs.map((l) => (l.codigo === codigo ? { ...l, costo } : l)));

  const piezas = sum(lineas, (l) => l.cantidad);
  const subtotal = r2(sum(lineas, (l) => l.cantidad * (aNum(l.costo) || 0)));
  const envioN = aNum(envio) || 0;
  const total = r2(subtotal + envioN);
  const tasaN = aNum(tasa) || 0;
  const prov = datos.proveedores.find((p) => p.nombre === proveedor);
  const minimo = prov?.pedidoMin ?? 0;
  const costosMal = lineas.some((l) => !(aNum(l.costo) >= 0) || l.costo.trim() === "");
  const cambiaCosto = lineas.some((l) => {
    const p = datos.productos.find((x) => x.codigo === l.codigo);
    return p && Math.abs(p.costo - aNum(l.costo)) > 0.0001;
  });
  const listo = piezas > 0 && !costosMal && !!proveedor && (pagadoEn !== "Bs" || tasaN > 0);

  const textoWa =
    `Hola, buenas. Quiero hacer un pedido para Navi:\n` +
    lineas
      .map((l) => {
        const p = datos.productos.find((x) => x.codigo === l.codigo)!;
        return `- ${l.cantidad} x ${nombreProducto(p)} (${p.color}, ${p.material})`;
      })
      .join("\n") +
    `\n\n¿Me confirman disponibilidad y el total? Gracias.`;

  async function guardar() {
    if (!listo) return;
    setGuardando(true);
    try {
      const nuevoId = await guardarPedido({
        id: existente?.id, fecha, proveedor, pagadoEn, tasa: pagadoEn === "Bs" ? tasaN : null,
        recibidoEl: llego ? existente?.recibidoEl ?? hoy : null, notas,
        lineas: lineas.map((l) => ({ codigo: l.codigo, cantidad: l.cantidad, costo: aNum(l.costo) })),
        envio: envioN, actualizarCostos: actualizar,
      });
      aviso(existente ? "Pedido guardado" : llego ? `Pedido anotado: ${plural(piezas, "pieza", "piezas")} ya en el stock` : `Pedido anotado: ${plural(piezas, "pieza", "piezas")} en camino`);
      router.push(`/compras?p=${nuevoId}`);
    } finally {
      setGuardando(false);
    }
  }

  const cats: [string, string][] = [["reponer", "Por reponer"], ...CATEGORIAS.filter(([k]) => datos.productos.some((p) => p.categoria === k && p.activo))];

  if (id && !existente)
    return (
      <div className="card empty" style={{ marginTop: 40 }}>
        No encontré ese pedido. <Link href="/compras" className="link-gold">Volver a compras</Link>
      </div>
    );

  return (
    <div className="vender">
      <div>
        <div className="row" style={{ gap: 12 }}>
          <Link href="/compras" className="icon-btn" aria-label="Volver a compras" title="Volver a compras"><Icon name="left" size={20} /></Link>
          <div className="grow">
            <h1 className="h1">{existente ? `Pedido del ${fmtCorta(existente.fecha)}` : "Nuevo pedido"}</h1>
            <p className="sub">Toca las piezas que vas a pedir. Cada toque suma una.</p>
          </div>
          <button className="btn sm light" onClick={() => setNuevoProd(true)}><Icon name="plus" size={16} stroke={2.4} />Producto nuevo</button>
        </div>
        <div className="input-wrap mt16">
          <Icon name="search" size={22} />
          <input className="input search" placeholder="Busca por nombre o código" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar pieza" />
        </div>
        <div className="chips mt12" role="group" aria-label="Filtros">
          <button className="chip" aria-pressed={cat === null} onClick={() => setCat(null)}>Todo</button>
          {cats.map(([k, label]) => (
            <button key={k} className="chip" aria-pressed={cat === k} onClick={() => setCat(cat === k ? null : k)}>{label}</button>
          ))}
        </div>
        <div className="prod-grid mt16" ref={gridRef}>
          {pags.visibles.map((p) => {
            const s = stock.get(p.codigo)!;
            const n = cant(p.codigo);
            return (
              <button key={p.codigo} className={`prod${n ? " sel" : ""}`} onClick={() => poner(p, n + 1)} aria-label={`${nombreProducto(p)}, costo ${fmtUsd(p.costo)}`} title={`${nombreProducto(p)}, costo ${fmtUsd(p.costo)}`}>
                <div className="ph"><Photo p={p} size="100%" radius={14} /></div>
                <span className="nm">{nombreProducto(p)}</span>
                <span className="pr num">{fmtUsd(p.costo)} <small className="muted" style={{ fontWeight: 500, fontSize: 11 }}>costo</small></span>
                <span className={`pill md tag ${s.estado === "Agotado" ? "bad" : s.estado === "Reponer" ? "warn" : ""}`} style={s.estado === "OK" ? { background: "var(--paper)" } : undefined}>
                  {s.stock <= 0 ? "No hay" : `Hay ${s.stock}`}{s.enCamino ? ` · +${s.enCamino} en camino` : ""}
                </span>
                {n > 0 && <span className="qty">{n}</span>}
                {!n && <span className="add" aria-hidden="true"><Icon name="plus" size={18} stroke={2.2} /></span>}
              </button>
            );
          })}
          {lista.length === 0 && <div className="empty">No hay piezas con este filtro.</div>}
        </div>
        <Paginador pagina={pags.pagina} total={pags.total} porPagina={pags.porPagina} cantidad={lista.length} irA={pags.irA} />
      </div>

      <aside className="panel" aria-label="Pedido">
        <div className="row between">
          <h2 className="h2" style={{ fontSize: 18 }}>Pedido</h2>
          <span className="pill">{plural(lineas.length, "modelo", "modelos")} · {plural(piezas, "pieza", "piezas")}</span>
        </div>
        {lineas.length === 0 ? (
          <div className="empty">Toca las piezas de la izquierda para armar el pedido.</div>
        ) : (
          <div className="carrito mt12" ref={listaRef} style={{ minHeight: Math.min(lineas.length, 1.5) * 65 }}>
            {lineas.map((l) => {
              const p = datos.productos.find((x) => x.codigo === l.codigo)!;
              return (
                <div key={l.codigo} className="row" style={{ padding: "10px 0", gap: 10 }}>
                  <Photo p={p} size={40} radius={10} />
                  <div className="grow">
                    <div className="bold ellipsis" style={{ fontSize: 13 }}>{nombreProducto(p)}</div>
                    <label className="costo-linea">
                      <span>$</span>
                      <input inputMode="decimal" value={l.costo} onChange={(e) => setCosto(l.codigo, e.target.value)} aria-label={`Costo de ${nombreProducto(p)}`} />
                      <span>c/u</span>
                    </label>
                  </div>
                  <div className="stepper">
                    <button onClick={() => poner(p, l.cantidad - 1)} aria-label="Quitar una" title="Quitar una"><Icon name="minus" size={16} stroke={2.2} /></button>
                    <span className="num">{l.cantidad}</span>
                    <button className="plus" onClick={() => poner(p, l.cantidad + 1)} aria-label="Añadir una" title="Añadir una"><Icon name="plus" size={16} stroke={2.2} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <hr />
        <div className="row" style={{ gap: 8 }}>
          <label className="field grow">
            <span className="label">Proveedor</span>
            <Select value={proveedor} onChange={setProveedor} ariaLabel="Proveedor" options={datos.proveedores.map((p) => ({ value: p.nombre, label: p.nombre }))} />
          </label>
          <label className="field" style={{ width: 150 }}>
            <span className="label">Fecha del pedido</span>
            <input className="input" type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} />
          </label>
        </div>
        <div className="row mt8" style={{ gap: 8, alignItems: "flex-end" }}>
          <div className="field">
            <span className="label">Pagaste en</span>
            <div className="segmented" style={{ width: 150 }}>
              {(["Bs", "$", "USDT"] as const).map((m) => <button type="button" key={m} aria-pressed={pagadoEn === m} onClick={() => setPagadoEn(m)}>{m}</button>)}
            </div>
          </div>
          {pagadoEn === "Bs" && (
            <label className="field grow"><span className="label">Tasa BCV</span><input className="input num" inputMode="decimal" value={tasa} onChange={(e) => setTasa(e.target.value)} /></label>
          )}
          <label className="field" style={{ width: pagadoEn === "Bs" ? 100 : undefined, flex: pagadoEn === "Bs" ? "none" : 1 }}>
            <span className="label">Envío ($)</span>
            <input className="input num" inputMode="decimal" placeholder="0" value={envio} onChange={(e) => setEnvio(e.target.value)} />
          </label>
        </div>

        <div className="total-box mt12">
          <div>
            <div className="lbl">Total del pedido</div>
            <div className="usd num">{fmtUsd(total)}</div>
            {envioN > 0 && <div className="rate" style={{ textAlign: "left" }}>{fmtUsd(subtotal)} + {fmtUsd(envioN)} de envío</div>}
          </div>
          {pagadoEn === "Bs" && tasaN > 0 && (
            <div>
              <div className="bs num">{fmtBs(total * tasaN)}</div>
              <div className="rate">a {fmtNum(tasaN)} Bs por $</div>
            </div>
          )}
        </div>
        {piezas > 0 && subtotal < minimo && <p className="tiny clay" style={{ margin: "6px 0 0" }}>Todavía no llega al pedido mínimo de {fmtUsd(minimo)}.</p>}

        <div className="row between mt12">
          <span style={{ fontSize: 13, fontWeight: 600 }}>{llego ? "Ya llegó: las piezas suman al stock" : "Viene en camino"}</span>
          <Switch on={llego} onChange={setLlego} label="Ya llegó" />
        </div>
        {cambiaCosto && (
          <label className="row mt8" style={{ gap: 8, fontSize: 12, cursor: "pointer" }}>
            <input type="checkbox" checked={actualizar} onChange={(e) => setActualizar(e.target.checked)} />
            <span>Cambió el costo de alguna pieza: actualizarlo en el producto</span>
          </label>
        )}

        <button className="btn block lg mt12" disabled={!listo || guardando} onClick={guardar}>
          {existente ? "Guardar cambios" : `Guardar pedido de ${fmtUsd(total)}`}
        </button>
        <div className="row mt8" style={{ gap: 8 }}>
          <a className={`btn light sm grow${lineas.length ? "" : " disabled"}`} href={lineas.length ? waLink(prov?.whatsapp ?? null, textoWa) : undefined} target="_blank" rel="noreferrer" aria-disabled={!lineas.length}>
            <Icon name="chat" size={16} stroke={2} />Enviar lista por WhatsApp
          </a>
          {existente && !existente.recibidoEl && (
            <button className="btn sm gold" onClick={async () => { await recibirPedido(existente.id, hoy); setLlego(true); aviso("Pedido recibido. El stock ya se actualizó."); }}>
              <Icon name="check" size={16} stroke={2.4} />Llegó hoy
            </button>
          )}
        </div>
        {existente && <button className="link-gold mt12" style={{ color: "var(--clay)" }} onClick={() => setBorrar(true)}>Borrar este pedido</button>}
      </aside>

      {nuevoProd && (
        <ProductoSheet
          producto={null}
          stockInicialCero
          onClose={() => setNuevoProd(false)}
          onGuardado={(p) => poner(p, 1)}
        />
      )}
      {borrar && existente && (
        <Sheet title="¿Borrar este pedido?" onClose={() => setBorrar(false)}>
          <p style={{ marginTop: 0 }}>Pedido del {fmtCorta(existente.fecha)} a {existente.proveedor}: {plural(piezas, "pieza", "piezas")}, {fmtUsd(total)}.</p>
          <p className="small muted">{existente.recibidoEl ? "Sus piezas salen del stock. " : ""}También se borra el gasto de envío. No se puede deshacer.</p>
          <div className="row mt16">
            <button className="btn light grow" onClick={() => setBorrar(false)}>Cancelar</button>
            <button className="btn grow" style={{ background: "var(--clay)" }} onClick={async () => { await borrarPedido(existente.id); aviso("Pedido borrado"); router.push("/compras"); }}>Borrar</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
