// Cambios sobre los datos. Son funciones puras: reciben los datos y devuelven las filas nuevas o cambiadas,
// para que la web (fase 1) y la app nativa (fase 2) guarden lo mismo.
import { fiadosDe, totalVenta } from "./calculos";
import type { Abono, Ajustes, Datos, Metodo, Producto, Venta } from "./types";
import { monedaDe, r2, sum, uid } from "./util";

export interface LineaCarrito {
  codigo: string;
  cantidad: number;
}

export interface NuevaVenta {
  fecha: string;
  cliente: string;
  lineas: LineaCarrito[];
  metodo: Metodo | null;
  tasa: number;
  fiado: boolean;
  canal?: string;
  entrega?: string;
  notas?: string;
  /** Captura del pago; se guarda en todas las filas de la venta. */
  comprobante?: string | null;
}

/** Una fila por producto, igual que en la hoja. */
export function crearVentas(n: NuevaVenta, productos: Producto[], ajustes: Ajustes): Venta[] {
  const emp = ajustes.bolsa + ajustes.impresion;
  return n.lineas
    .filter((l) => l.cantidad > 0)
    .map((l) => {
      const p = productos.find((x) => x.codigo === l.codigo);
      if (!p) throw new Error(`No existe el producto ${l.codigo}`);
      return {
        id: uid(),
        fecha: n.fecha,
        cliente: n.cliente.trim(),
        codigo: p.codigo,
        cantidad: l.cantidad,
        precio: p.precio,
        descuento: 0,
        delivery: 0,
        metodo: n.fiado ? null : n.metodo,
        tasa: !n.fiado && monedaDe(n.metodo) === "Bs" ? n.tasa : null,
        canal: n.canal || "En persona",
        entrega: n.entrega || "En persona",
        estado: n.fiado ? "Fiado" : "Pagado",
        cobradoEl: n.fiado ? null : n.fecha,
        costoUnit: p.costo + emp,
        notas: n.notas || "",
        comprobante: n.fiado ? null : n.comprobante ?? null,
      } satisfies Venta;
    });
}

export const totalCarrito = (lineas: LineaCarrito[], productos: Producto[]) =>
  r2(lineas.reduce((s, l) => s + (productos.find((p) => p.codigo === l.codigo)?.precio || 0) * l.cantidad, 0));

export interface ResultadoAbono {
  abono: Abono;
  /** Ventas que pasan a Pagado cuando el abono salda la deuda. */
  ventasPagadas: Venta[];
  /** Abonos anteriores que quedan marcados como saldados. */
  abonosSaldados: Abono[];
  saldada: boolean;
}

export function registrarAbono(
  d: Pick<Datos, "ventas" | "abonos">,
  a: { cliente: string; monto: number; fecha: string; metodo: Metodo | null; tasa: number; notas?: string; comprobante?: string | null },
): ResultadoAbono {
  const deuda = fiadosDe(d, a.fecha).find((x) => x.cliente.toLowerCase() === a.cliente.trim().toLowerCase());
  const abono: Abono = {
    id: uid(),
    fecha: a.fecha,
    cliente: a.cliente.trim(),
    monto: r2(a.monto),
    metodo: a.metodo,
    notas: a.notas || "",
    saldado: false,
    tasa: monedaDe(a.metodo) === "Bs" ? a.tasa : null,
    comprobante: a.comprobante ?? null,
  };
  if (!deuda || r2(deuda.abonado + abono.monto) < deuda.total) {
    return { abono, ventasPagadas: [], abonosSaldados: [], saldada: false };
  }
  return {
    abono: { ...abono, saldado: true },
    ventasPagadas: deuda.ventas.map((v) => pagadaConAbonos(v, a.fecha)),
    abonosSaldados: deuda.abonos.map((x) => ({ ...x, saldado: true })),
    saldada: true,
  };
}

/**
 * Una venta fiada que se terminó de pagar con abonos. El dinero ya entró al cierre con cada abono
 * (con su método y su tasa), así que la venta queda sin método para no contarlo dos veces.
 * La venta (lo vendido y su ganancia) cuenta en la semana en que se saldó, nunca antes de venderse.
 */
const pagadaConAbonos = (v: Venta, fecha: string): Venta => ({
  ...v,
  estado: "Pagado",
  cobradoEl: fecha > v.fecha ? fecha : v.fecha,
  metodo: null,
  tasa: null,
});

/**
 * Después de una devolución o de borrar una venta fiada, lo abonado puede alcanzar (o pasar) lo que queda.
 * Si es así, la deuda se cierra: sus ventas pasan a Pagado y sus abonos quedan saldados.
 * `sobra` es lo que se le debe devolver al cliente porque abonó de más.
 */
export function saldarSiCubre(
  d: Pick<Datos, "ventas" | "abonos">,
  cliente: string,
  fecha: string,
): { ventas: Venta[]; abonos: Abono[]; sobra: number } | null {
  const k = cliente.trim().toLowerCase();
  const fiadas = d.ventas.filter((v) => v.estado === "Fiado" && v.cliente.trim().toLowerCase() === k);
  if (!fiadas.length) return null;
  const compras = fiadas.filter((v) => v.cantidad > 0);
  const desde = (compras.length ? compras : fiadas).map((v) => v.fecha).sort()[0];
  const abonos = d.abonos.filter((a) => !a.saldado && a.cliente.trim().toLowerCase() === k && (!a.fecha || a.fecha >= desde));
  const total = r2(sum(fiadas, totalVenta));
  const abonado = r2(sum(abonos, (a) => a.monto));
  if (abonado < total - 0.004) return null;
  return {
    ventas: fiadas.map((v) => pagadaConAbonos(v, fecha)),
    abonos: abonos.map((a) => ({ ...a, saldado: true })),
    sobra: r2(Math.max(0, abonado - total)),
  };
}

export const faltaDe = (d: Pick<Datos, "ventas" | "abonos">, cliente: string, hoy: string) =>
  fiadosDe(d, hoy).find((x) => x.cliente.toLowerCase() === cliente.trim().toLowerCase())?.falta ?? 0;

export { totalVenta };
