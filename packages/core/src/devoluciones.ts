// Devoluciones y cambios. Una devolución es una fila de venta con cantidad negativa enlazada a la venta original:
// así el stock, el cierre, los fiados y el reparto se corrigen solos, con las mismas cuentas de siempre.
import { crearVentas, type LineaCarrito } from "./acciones";
import { totalVenta } from "./calculos";
import type { Datos, Metodo, Venta } from "./types";
import { monedaDe, r2, sum, uid } from "./util";

export const esDevolucion = (v: Venta) => v.cantidad < 0;

/** Piezas de esa venta que ya se devolvieron. */
export const devueltasDe = (ventas: readonly Venta[], id: string) =>
  -sum(ventas.filter((v) => v.devolucionDe === id), (v) => v.cantidad);

/** Piezas que todavía se pueden devolver de esa venta. */
export const devolviblesDe = (ventas: readonly Venta[], v: Venta) =>
  esDevolucion(v) ? 0 : Math.max(0, v.cantidad - devueltasDe(ventas, v.id));

export interface NuevaDevolucion {
  ventaId: string;
  /** Piezas que devuelve (positivo). */
  cantidad: number;
  fecha: string;
  /** Cómo se mueve la diferencia de dinero. Se ignora si la venta original fue fiada. */
  metodo: Metodo | null;
  tasa: number;
  /** Si es un cambio, las piezas que se lleva a cambio. */
  cambio?: LineaCarrito[];
  notas?: string;
}

/** Devuelve las filas nuevas: la devolución (negativa) y, si es un cambio, las piezas que se lleva. */
export function crearDevolucion(d: Pick<Datos, "ventas" | "productos" | "ajustes">, n: NuevaDevolucion): Venta[] {
  const v = d.ventas.find((x) => x.id === n.ventaId);
  if (!v) throw new Error("No existe esa venta");
  if (esDevolucion(v)) throw new Error("Esa fila ya es una devolución");
  const max = devolviblesDe(d.ventas, v);
  if (!Number.isInteger(n.cantidad) || n.cantidad < 1 || n.cantidad > max)
    throw new Error(`Se pueden devolver de 1 a ${max} piezas`);
  const fiado = v.estado === "Fiado";
  const metodo = fiado ? null : n.metodo;
  const tasa = !fiado && monedaDe(metodo) === "Bs" ? n.tasa : null;
  const lineas = (n.cambio ?? []).filter((l) => l.cantidad > 0);
  const motivo = n.notas?.trim();
  const devolucion: Venta = {
    ...v,
    id: uid(),
    fecha: n.fecha,
    cantidad: -n.cantidad,
    // El descuento de la venta original se devuelve en proporción.
    descuento: -r2(((v.descuento || 0) * n.cantidad) / v.cantidad),
    delivery: 0,
    metodo,
    tasa,
    cobradoEl: fiado ? null : n.fecha,
    devolucionDe: v.id,
    // La captura era del pago original, no de este reembolso.
    comprobante: null,
    notas: [lineas.length ? "Cambio" : "Devolución", motivo].filter(Boolean).join(": "),
  };
  const nuevas = lineas.length
    ? crearVentas(
        { fecha: n.fecha, cliente: v.cliente, lineas, metodo, tasa: n.tasa, fiado, canal: v.canal, entrega: v.entrega, notas: "Cambio" },
        d.productos,
        d.ajustes,
      )
    : [];
  return [devolucion, ...nuevas];
}

/** Lo que mueve un cambio o devolución: positivo, la cliente paga; negativo, se le devuelve. */
export const diferenciaDe = (filas: readonly Venta[]) => r2(sum(filas, totalVenta));
