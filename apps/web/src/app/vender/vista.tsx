"use client";
import {
  fmtBs, fmtNum, fmtUsd, monedaDe, nombreProducto, pideCaptura, stockDe, totalCarrito, type LineaCarrito, type Metodo, type Venta,
} from "@navi/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { ClientaPicker } from "@/components/ClientaPicker";
import { Paginador, usePaginas } from "@/components/Paginas";
import { Icon } from "@/components/Icon";
import { MetodoPicker } from "@/components/Metodos";
import { CapturaInput } from "@/components/Comprobante";
import { TasaCobro, useTasaCobro } from "@/components/TasaCobro";
import { ResumenSheet } from "@/components/ResumenSheet";
import { Photo, Switch } from "@/components/ui";
import { CATEGORIAS } from "@/lib/categorias";
import { entregaCaja, marcarPedido, METODO_CAJA, PASANDO, type PedidoWeb } from "@/lib/pedidosWeb";
import { useStore } from "@/lib/store";
import { plural } from "@/lib/textos";


/** Pedido web que se está pasando a venta (viene de «Pedidos web»). */
function leerPasando(): PedidoWeb | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(PASANDO);
    return raw ? (JSON.parse(raw) as PedidoWeb) : null;
  } catch {
    return null;
  }
}

export default function Vender() {
  const { datos, vender, aviso } = useStore();
  const [web, setWeb] = useState<PedidoWeb | null>(leerPasando);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [carrito, setCarrito] = useState<LineaCarrito[]>(() => (leerPasando()?.items ?? []).map((i) => ({ codigo: i.codigo, cantidad: i.cantidad })));
  const [hecha, setHecha] = useState<Venta[] | null>(null);
  const [cliente, setCliente] = useState(() => leerPasando()?.nombre ?? "");
  const [metodo, setMetodo] = useState<Metodo>(() => { const w = leerPasando(); return w ? METODO_CAJA[w.metodo] : "Pago móvil (Bs)"; });
  const [captura, setCaptura] = useState<Blob | null>(null);
  const tc = useTasaCobro();
  const [fiado, setFiado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const stock = useMemo(() => new Map(stockDe(datos).map((s) => [s.producto.codigo, s])), [datos]);
  const cats = useMemo(() => CATEGORIAS.filter(([k]) => datos.productos.some((p) => p.categoria === k && p.activo)), [datos.productos]);
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return datos.productos
      .filter((p) => p.activo && (!cat || p.categoria === cat) && (!t || `${p.codigo} ${nombreProducto(p)}`.toLowerCase().includes(t)))
      .sort((a, b) => Number((stock.get(b.codigo)?.stock ?? 0) > 0) - Number((stock.get(a.codigo)?.stock ?? 0) > 0));
  }, [datos.productos, q, cat, stock]);
  const gridRef = useRef<HTMLDivElement>(null);
  const pags = usePaginas(lista, gridRef, `${q}|${cat}`);
  const recientes = useMemo(() => {
    const vistos: string[] = [];
    for (const v of [...datos.ventas].sort((a, b) => b.fecha.localeCompare(a.fecha))) {
      if (v.cliente && !vistos.includes(v.cliente)) vistos.push(v.cliente);
      if (vistos.length === 4) break;
    }
    return vistos;
  }, [datos.ventas]);

  // La lista de la venta tiene su propio scroll; al añadir una pieza nueva baja hasta ella.
  const listaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listaRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [carrito.length]);

  const cant = (codigo: string) => carrito.find((l) => l.codigo === codigo)?.cantidad || 0;
  const poner = (codigo: string, n: number) => {
    const max = stock.get(codigo)?.stock ?? 0;
    const c = Math.max(0, Math.min(n, max));
    setCarrito((xs) => (c === 0 ? xs.filter((l) => l.codigo !== codigo) : xs.some((l) => l.codigo === codigo) ? xs.map((l) => (l.codigo === codigo ? { ...l, cantidad: c } : l)) : [...xs, { codigo, cantidad: c }]));
  };
  const total = totalCarrito(carrito, datos.productos);
  const piezas = carrito.reduce((s, l) => s + l.cantidad, 0);
  const enBs = monedaDe(metodo) === "Bs";
  // Fiado: los Bs se muestran a la tasa BCV; se cobra después con su propia tasa.
  const tasa = enBs && !fiado ? tc.tasa : datos.ajustes.tasaHoy;
  const listo = piezas > 0 && cliente.trim().length > 0 && (fiado || !enBs || tasa > 0);

  async function guardar() {
    if (!listo) return;
    setGuardando(true);
    try {
      const filas = await vender({
        cliente,
        lineas: carrito,
        metodo,
        tasa,
        fiado,
        captura: pideCaptura(metodo) ? captura : null,
        ...(web ? { canal: "Tienda web", entrega: entregaCaja(web), notas: `Pedido web ${web.numero}${web.nota ? ` · ${web.nota}` : ""}` } : {}),
      });
      if (web) {
        try {
          await marcarPedido(web.id, "Confirmado");
        } catch {
          aviso(`La venta se guardó, pero no se pudo marcar el pedido ${web.numero}. Cancélalo en Pedidos web.`);
        }
        sessionStorage.removeItem(PASANDO);
        setWeb(null);
      }
      setHecha(filas);
      aviso(`${fiado ? "Fiado anotado" : "Venta guardada"}: ${fmtUsd(total)} de ${cliente.trim()}`);
      setCarrito([]);
      setCliente("");
      setFiado(false);
      setCaptura(null);
      tc.reiniciar();
    } catch {
      aviso("No se pudo guardar la venta. Revisa la conexión e inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="vender">
      <div>
        <h1 className="h1">Nueva venta</h1>
        <p className="sub">Toca una pieza para añadirla a la venta.</p>
        <div className="input-wrap mt16">
          <Icon name="search" size={22} />
          <input className="input search" placeholder="Busca por nombre o código" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar pieza" />
        </div>
        <div className="chips mt12" role="group" aria-label="Categorías">
          <button className="chip" aria-pressed={!cat} onClick={() => setCat(null)}>Todo</button>
          {cats.map(([k, label]) => (
            <button key={k} className="chip" aria-pressed={cat === k} onClick={() => setCat(cat === k ? null : k)}>{label}</button>
          ))}
        </div>
        <div className="prod-grid mt16" ref={gridRef}>
          {pags.visibles.map((p) => {
            const s = stock.get(p.codigo)!;
            const n = cant(p.codigo);
            const off = s.stock <= 0;
            const lleno = n >= s.stock;
            return (
              <button key={p.codigo} className={`prod${n ? " sel" : ""}${off ? " off" : ""}`} disabled={off} onClick={() => poner(p.codigo, n + 1)} aria-label={`${nombreProducto(p)}, ${fmtUsd(p.precio)}${off ? ", agotado" : ""}`} title={`${nombreProducto(p)}, ${fmtUsd(p.precio)}${off ? ", agotado" : ""}`}>
                <div className="ph"><Photo p={p} size="100%" dim={off} radius={14} /></div>
                <span className="nm">{nombreProducto(p)}</span>
                <span className="pr num">{fmtUsd(p.precio)}</span>
                {off ? (
                  <span className="pill md bad tag"><Icon name="xc" size={12} stroke={2.2} />Agotado</span>
                ) : (
                  <span className="pill md tag" style={{ background: "var(--paper)" }}>{s.stock === 1 ? "Queda 1" : `Quedan ${s.stock}`}</span>
                )}
                {n > 0 && <span className="qty">{n}</span>}
                {!off && !n && !lleno && <span className="add" aria-hidden="true"><Icon name="plus" size={18} stroke={2.2} /></span>}
              </button>
            );
          })}
          {lista.length === 0 && <div className="empty">No hay piezas con «{q}».</div>}
        </div>
        <Paginador pagina={pags.pagina} total={pags.total} porPagina={pags.porPagina} cantidad={lista.length} irA={pags.irA} />
      </div>

      <aside className="panel" aria-label="Venta actual">
        {web && (
          <div className="pw-aviso">
            <Icon name="receipt" size={16} />
            <span>
              Pedido web <b>{web.numero}</b> de {web.nombre}
            </span>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem(PASANDO);
                setWeb(null);
                setCarrito([]);
                setCliente("");
              }}
              title="Dejar de pasar este pedido"
            >
              Quitar
            </button>
          </div>
        )}
        <div className="row between">
          <h2 className="h2" style={{ fontSize: 18 }}>Venta actual</h2>
          <span className="pill">{plural(piezas, "pieza", "piezas")}</span>
        </div>
        {carrito.length === 0 ? (
          <div className="empty">Toca las piezas de la izquierda para empezar.</div>
        ) : (
          <div className="carrito mt12" ref={listaRef} style={{ minHeight: Math.min(carrito.length, 1.5) * 65 }}>
            {carrito.map((l) => {
              const p = datos.productos.find((x) => x.codigo === l.codigo)!;
              const max = stock.get(l.codigo)?.stock ?? 0;
              return (
                <div key={l.codigo} className="row" style={{ padding: "10px 0" }}>
                  <Photo p={p} size={44} radius={10} />
                  <div className="grow">
                    <div className="bold ellipsis" style={{ fontSize: 14 }}>{nombreProducto(p)}</div>
                    <div className="small muted num">{fmtUsd(p.precio)}</div>
                  </div>
                  <div className="stepper">
                    <button onClick={() => poner(l.codigo, l.cantidad - 1)} aria-label="Quitar una" title="Quitar una"><Icon name="minus" size={16} stroke={2.2} /></button>
                    <span className="num">{l.cantidad}</span>
                    <button className="plus" onClick={() => poner(l.codigo, l.cantidad + 1)} disabled={l.cantidad >= max} aria-label="Añadir una" title="Añadir una"><Icon name="plus" size={16} stroke={2.2} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <hr />
        <div className="field">
          <span className="label">Cliente</span>
          <ClientaPicker value={cliente} onChange={setCliente} />
        </div>
        <div className="chips mt8" style={{ flexWrap: "wrap" }}>
          {recientes.map((c) => (
            <button key={c} className="chip sm" aria-pressed={cliente === c} onClick={() => setCliente(c)}>{c}</button>
          ))}
        </div>

        <div className="row between mt16">
          <span style={{ fontSize: 14, fontWeight: 500 }}>Es fiado, me paga después</span>
          <Switch on={fiado} onChange={setFiado} label="Es fiado" />
        </div>

        {!fiado && (
          <>
            <div className="label mt16" style={{ marginBottom: 6 }}>Cómo pagó</div>
            <MetodoPicker value={metodo} onChange={setMetodo} />
            {enBs && <div className="mt8"><TasaCobro t={tc} /></div>}
            {pideCaptura(metodo) && <div className="mt8"><CapturaInput value={captura} onChange={setCaptura} /></div>}
          </>
        )}

        <div className="total-box mt16">
          <div>
            <div className="lbl">{fiado ? "Queda debiendo" : "Total"}</div>
            <div className="usd num">{fmtUsd(total)}</div>
          </div>
          {(enBs || fiado) && tasa > 0 && (
            <div>
              <div className="bs num">{fmtBs(total * tasa)}</div>
              <div className="rate">a {fmtNum(tasa)} Bs por $</div>
            </div>
          )}
        </div>
        {enBs && !fiado && !tasa && <p className="small clay">Falta la tasa. Escríbela en «Tasa de este cobro».</p>}

        <button className="btn block lg mt16" disabled={!listo || guardando} onClick={guardar}>
          {fiado ? `Anotar fiado de ${fmtUsd(total)}` : `Guardar venta de ${fmtUsd(total)}`}
        </button>
        {piezas > 0 && !cliente.trim() && <p className="tiny muted" style={{ textAlign: "center", marginTop: 8 }}>Escribe el nombre del cliente para guardar.</p>}
      </aside>
      {hecha && <ResumenSheet filas={hecha} titulo="Venta guardada. ¿Le mandas el resumen?" onClose={() => setHecha(null)} />}
    </div>
  );
}
