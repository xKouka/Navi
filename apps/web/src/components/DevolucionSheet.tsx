"use client";
import {
  devueltasDe, devolviblesDe, fmtBs, fmtCorta, fmtNum, fmtUsd, monedaDe, nombreProducto, r2, stockDe, totalVenta,
  type LineaCarrito, type Metodo, type Venta,
} from "@navi/core";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { Icon } from "./Icon";
import { MetodoPicker } from "./Metodos";
import { TasaCobro, useTasaCobro } from "./TasaCobro";
import { Photo, Sheet } from "./ui";

/** Devolver piezas de una venta o cambiarlas por otras. */
export function DevolucionSheet({ venta, onClose, onHecho }: { venta: Venta; onClose: () => void; onHecho: (filas: Venta[]) => void }) {
  const { datos, devolver, aviso } = useStore();
  const max = devolviblesDe(datos.ventas, venta);
  const ya = devueltasDe(datos.ventas, venta.id);
  const p = datos.productos.find((x) => x.codigo === venta.codigo);
  const fiado = venta.estado === "Fiado";
  const tc = useTasaCobro();

  const [tipo, setTipo] = useState<"devolver" | "cambiar">("devolver");
  const [cant, setCant] = useState(Math.min(1, max));
  const [lineas, setLineas] = useState<LineaCarrito[]>([]);
  const [q, setQ] = useState("");
  const [motivo, setMotivo] = useState("");
  const [metodo, setMetodo] = useState<Metodo | null>(venta.metodo ?? "Pago móvil (Bs)");
  const [guardando, setGuardando] = useState(false);

  const stock = useMemo(() => new Map(stockDe(datos).map((s) => [s.producto.codigo, s.stock])), [datos]);
  const disponibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    return datos.productos
      .filter((x) => x.activo && (stock.get(x.codigo) ?? 0) > 0)
      .filter((x) => !t || `${nombreProducto(x)} ${x.codigo}`.toLowerCase().includes(t));
  }, [datos.productos, stock, q]);

  // Precio por pieza que se devuelve, con su parte del descuento.
  const unit = venta.cantidad ? totalVenta({ ...venta, delivery: 0 }) / venta.cantidad : 0;
  const devuelve = r2(unit * cant);
  const cambio = tipo === "cambiar" ? lineas : [];
  const llevaPiezas = cambio.reduce((s, l) => s + l.cantidad, 0);
  const lleva = r2(cambio.reduce((s, l) => s + (datos.productos.find((x) => x.codigo === l.codigo)?.precio ?? 0) * l.cantidad, 0));
  const dif = r2(lleva - devuelve);
  const enBs = !fiado && monedaDe(metodo) === "Bs";
  const tasa = enBs ? tc.tasa : datos.ajustes.tasaHoy;
  const listo = cant >= 1 && cant <= max && (tipo === "devolver" || llevaPiezas > 0) && (fiado || dif === 0 || !!metodo) && (!enBs || dif === 0 || tasa > 0);

  const poner = (codigo: string, n: number) => {
    const c = Math.max(0, Math.min(n, stock.get(codigo) ?? 0));
    setLineas((xs) => (c === 0 ? xs.filter((l) => l.codigo !== codigo) : xs.some((l) => l.codigo === codigo) ? xs.map((l) => (l.codigo === codigo ? { ...l, cantidad: c } : l)) : [...xs, { codigo, cantidad: c }]));
  };
  const cantDe = (codigo: string) => lineas.find((l) => l.codigo === codigo)?.cantidad ?? 0;

  async function guardar() {
    if (!listo) return;
    setGuardando(true);
    try {
      const filas = await devolver({ ventaId: venta.id, cantidad: cant, metodo, cambio, notas: motivo, tasa });
      aviso(tipo === "cambiar" ? "Cambio guardado" : `Devolución de ${fmtUsd(devuelve)} guardada`);
      onHecho(filas);
    } catch (e) {
      aviso(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setGuardando(false);
    }
  }

  const resultado = fiado
    ? dif < 0
      ? { lbl: "Se descuenta de su deuda", val: fmtUsd(-dif) }
      : dif > 0
        ? { lbl: "Se suma a su deuda", val: fmtUsd(dif) }
        : { lbl: "Su deuda queda igual", val: fmtUsd(0) }
    : dif < 0
      ? { lbl: "Le devuelves", val: fmtUsd(-dif) }
      : dif > 0
        ? { lbl: "Te paga la diferencia", val: fmtUsd(dif) }
        : { lbl: "Queda parejo", val: fmtUsd(0) };

  return (
    <Sheet title="Devolución o cambio" onClose={onClose} ancho={620}>
      <div className="dev-head">
        {p && <Photo p={p} size={56} radius={12} />}
        <div className="grow">
          <div className="bold">{p ? nombreProducto(p) : venta.codigo}{venta.cantidad > 1 ? ` × ${venta.cantidad}` : ""}</div>
          <div className="small muted">
            {venta.cliente} · {fmtCorta(venta.fecha)} · {fmtUsd(totalVenta(venta))} · {fiado ? "Fiado" : venta.metodo ?? "Pagado"}
          </div>
          {ya > 0 && <div className="tiny clay mt8">Ya devolvió {ya} de esta venta.</div>}
        </div>
      </div>

      {max === 0 ? (
        <p className="small muted mt16">Ya devolvió todas las piezas de esta venta.</p>
      ) : (
        <>
          <div className="segmented mt16">
            <button type="button" aria-pressed={tipo === "devolver"} onClick={() => setTipo("devolver")}>Devuelve la pieza</button>
            <button type="button" aria-pressed={tipo === "cambiar"} onClick={() => setTipo("cambiar")}>La cambia por otra</button>
          </div>

          <div className="row between mt16">
            <div>
              <div className="label" style={{ margin: 0 }}>Piezas que devuelve</div>
              <div className="tiny muted">Vuelven al stock.</div>
            </div>
            <div className="stepper">
              <button type="button" onClick={() => setCant((n) => Math.max(1, n - 1))} disabled={cant <= 1} aria-label="Una menos" title="Una menos"><Icon name="minus" size={16} stroke={2.2} /></button>
              <span className="num">{cant}</span>
              <button type="button" className="plus" onClick={() => setCant((n) => Math.min(max, n + 1))} disabled={cant >= max} aria-label="Una más" title="Una más"><Icon name="plus" size={16} stroke={2.2} /></button>
            </div>
          </div>

          {tipo === "cambiar" && (
            <div className="mt16">
              <div className="label">Se lleva a cambio</div>
              <div className="input-wrap">
                <Icon name="search" size={18} />
                <input className="input search" style={{ height: 40, fontSize: 13 }} placeholder="Busca la pieza nueva" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar pieza nueva" />
              </div>
              <div className="dev-lista mt8">
                {disponibles.map((x) => {
                  const n = cantDe(x.codigo);
                  return (
                    <div key={x.codigo} className="row">
                      <Photo p={x} size={38} radius={9} />
                      <div className="grow">
                        <div className="bold ellipsis" style={{ fontSize: 13 }}>{nombreProducto(x)}</div>
                        <div className="tiny muted num">{fmtUsd(x.precio)} · quedan {stock.get(x.codigo)}</div>
                      </div>
                      {n === 0 ? (
                        <button type="button" className="btn light sm" onClick={() => poner(x.codigo, 1)}><Icon name="plus" size={14} stroke={2.4} />Añadir</button>
                      ) : (
                        <div className="stepper">
                          <button type="button" onClick={() => poner(x.codigo, n - 1)} aria-label="Quitar una" title="Quitar una"><Icon name="minus" size={16} stroke={2.2} /></button>
                          <span className="num">{n}</span>
                          <button type="button" className="plus" onClick={() => poner(x.codigo, n + 1)} disabled={n >= (stock.get(x.codigo) ?? 0)} aria-label="Añadir una" title="Añadir una"><Icon name="plus" size={16} stroke={2.2} /></button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {disponibles.length === 0 && <div className="empty" style={{ padding: 16 }}>No hay piezas disponibles con «{q}».</div>}
              </div>
            </div>
          )}

          <label className="field mt16">
            <span className="label">Motivo (opcional)</span>
            <input className="input" placeholder="Ej.: le quedó grande, venía dañada" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </label>

          <div className="dev-cuenta mt16">
            <div className="row between"><span>Devuelve {cant > 1 ? `${cant} piezas` : "1 pieza"}</span><span className="num">{fmtUsd(devuelve)}</span></div>
            {tipo === "cambiar" && <div className="row between"><span>Se lleva {llevaPiezas === 1 ? "1 pieza" : `${llevaPiezas} piezas`}</span><span className="num">{fmtUsd(lleva)}</span></div>}
            <div className="row between fin"><span>{resultado.lbl}</span><span className="num">{resultado.val}</span></div>
            {enBs && dif !== 0 && tasa > 0 && <div className="tiny muted right">{fmtBs(Math.abs(dif) * tasa)} a {fmtNum(tasa)} Bs por $</div>}
          </div>

          {!fiado && dif !== 0 && (
            <>
              <div className="label mt16" style={{ marginBottom: 6 }}>{dif < 0 ? "Cómo le devuelves el dinero" : "Cómo te paga la diferencia"}</div>
              <MetodoPicker value={metodo} onChange={setMetodo} />
              {enBs && <div className="mt8"><TasaCobro t={tc} /></div>}
            </>
          )}
          {enBs && dif !== 0 && !tasa && <p className="small clay">Falta la tasa. Escríbela en «Tasa de este cobro».</p>}

          <button className="btn block lg mt16" disabled={!listo || guardando} onClick={guardar}>
            {guardando ? "Guardando…" : tipo === "cambiar" ? "Guardar cambio" : "Guardar devolución"}
          </button>
        </>
      )}
    </Sheet>
  );
}
