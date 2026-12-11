// Pedidos al proveedor: cada uno junta muchas líneas de compra.
import type { Compra, Datos, Pedido } from "./types";
import { r2, sum } from "./util";

export interface ResumenPedido {
  pedido: Pedido;
  lineas: Compra[];
  modelos: number;
  piezas: number;
  /** Costo de la mercancía, sin envío. */
  total: number;
  envio: number;
  totalBs: number | null;
}

const enUsd = (d: Pick<Datos, "gastos">, id: string | null) => {
  const g = id ? d.gastos.find((x) => x.id === id) : null;
  if (!g) return 0;
  return g.pagadoEn === "Bs" ? (g.tasa ? r2(g.monto / g.tasa) : 0) : g.monto;
};

export function resumenPedido(d: Pick<Datos, "compras" | "gastos">, p: Pedido): ResumenPedido {
  const lineas = d.compras.filter((c) => c.pedido === p.id);
  const total = r2(sum(lineas, (c) => c.cantidad * c.costo));
  return {
    pedido: p,
    lineas,
    modelos: new Set(lineas.map((c) => c.codigo)).size,
    piezas: sum(lineas, (c) => c.cantidad),
    total,
    envio: enUsd(d, p.gastoEnvio),
    totalBs: p.pagadoEn === "Bs" && p.tasa ? r2(total * p.tasa) : null,
  };
}

/** Pedidos más recientes primero; los que vienen en camino van arriba. */
export function pedidosDe(d: Pick<Datos, "compras" | "gastos" | "pedidos">): ResumenPedido[] {
  return d.pedidos
    .map((p) => resumenPedido(d, p))
    .sort((a, b) => Number(!!a.pedido.recibidoEl) - Number(!!b.pedido.recibidoEl) || b.pedido.fecha.localeCompare(a.pedido.fecha));
}

/**
 * Datos guardados antes de que existieran los pedidos: junta las compras sueltas del mismo día y proveedor
 * en un pedido ya recibido. Si ya están migrados, devuelve los mismos datos.
 */
export function migrarPedidos<T extends Omit<Datos, "pedidos"> & { pedidos?: Pedido[] }>(d: T): T & { pedidos: Pedido[] } {
  const pedidos = [...(d.pedidos ?? [])];
  const sueltas = d.compras.filter((c) => !c.pedido);
  if (d.pedidos && !sueltas.length) return d as T & { pedidos: Pedido[] };
  const grupos = new Map<string, Pedido>();
  const compras = d.compras.map((c) => {
    if (c.pedido) return c;
    const k = `${c.fecha}|${c.proveedor}|${c.tasa ?? ""}`;
    let p = grupos.get(k);
    if (!p) {
      p = { id: `ped-${c.fecha}-${grupos.size + 1}`, fecha: c.fecha, proveedor: c.proveedor, pagadoEn: c.tasa ? "Bs" : "$", tasa: c.tasa, gastoEnvio: null, recibidoEl: c.fecha, notas: "" };
      grupos.set(k, p);
      pedidos.push(p);
    }
    return { ...c, pedido: p.id };
  });
  return { ...d, compras, pedidos };
}
