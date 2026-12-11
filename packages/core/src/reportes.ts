// Reportes: qué se vende, qué deja ganancia, quién compra y qué está parado.
import { costoVenta, stockDe, totalVenta } from "./calculos";

import { nombreProducto } from "./formato";
import type { Datos, Producto, Venta } from "./types";
import { addDays, daysBetween, monday, r2, sum } from "./util";

export interface FilaReporte {
  clave: string;
  nombre: string;
  piezas: number;
  ventas: number;
  ganancia: number;
  /** Ganancia sobre ventas, de 0 a 1. */
  margen: number;
  devueltas: number;
}

export interface Dormido {
  producto: Producto;
  stock: number;
  /** Capital parado: piezas en casa a costo. */
  capital: number;
  /** Días desde la última venta; null si nunca se vendió. */
  dias: number | null;
}

export interface Reporte {
  desde: string;
  hasta: string;
  ventas: number;
  costo: number;
  ganancia: number;
  margen: number;
  piezas: number;
  /** Compras distintas (mismo día y cliente). */
  compras: number;
  ticket: number;
  devueltas: number;
  montoDevuelto: number;
  /** Piezas devueltas sobre piezas vendidas, de 0 a 1. */
  tasaDevolucion: number;
  clientes: number;
  clientesNuevos: number;
  productos: FilaReporte[];
  categorias: FilaReporte[];
  clientesTop: FilaReporte[];
  canales: FilaReporte[];
  semanas: { semana: string; ventas: number; ganancia: number }[];
  dormidos: Dormido[];
}

function agrupar(vs: readonly Venta[], clave: (v: Venta) => string, nombre: (k: string) => string): FilaReporte[] {
  const m = new Map<string, Venta[]>();
  for (const v of vs) {
    const k = clave(v);
    m.set(k, [...(m.get(k) ?? []), v]);
  }
  return [...m.entries()]
    .map(([k, xs]) => {
      const ventas = r2(sum(xs, totalVenta));
      // Se resta el costo total (sin redondear fila por fila), igual que en el cierre.
      const ganancia = r2(ventas - sum(xs, costoVenta));
      return {
        clave: k,
        nombre: nombre(k),
        piezas: sum(xs, (v) => v.cantidad),
        ventas,
        ganancia,
        margen: ventas > 0 ? ganancia / ventas : 0,
        devueltas: -sum(xs.filter((v) => v.cantidad < 0), (v) => v.cantidad),
      };
    })
    .sort((a, b) => b.ganancia - a.ganancia || b.ventas - a.ventas);
}

/** Reporte de las ventas hechas entre dos fechas (incluidas). `diasDormido` marca lo que no se vende hace tanto. */
export function reporteDe(d: Datos, desde: string, hasta: string, diasDormido = 30): Reporte {
  const vs = d.ventas.filter((v) => v.fecha >= desde && v.fecha <= hasta);
  const brutas = vs.filter((v) => v.cantidad > 0);
  const devs = vs.filter((v) => v.cantidad < 0);
  const ventas = r2(sum(vs, totalVenta));
  const costo = r2(sum(vs, costoVenta));
  const ganancia = r2(ventas - costo);
  const compras = new Set(brutas.map((v) => `${v.fecha}|${v.cliente.trim().toLowerCase()}`)).size;
  const piezasBrutas = sum(brutas, (v) => v.cantidad);
  const devueltas = -sum(devs, (v) => v.cantidad);
  const prod = new Map(d.productos.map((p) => [p.codigo, p]));
  const nombreDe = (c: string) => (prod.get(c) ? nombreProducto(prod.get(c)!) : c);
  const cliente = (v: Venta) => v.cliente.trim() || "Sin nombre";

  const primeraCompra = new Map<string, string>();
  for (const v of d.ventas)
    if (v.cantidad > 0) {
      const k = cliente(v).toLowerCase();
      if (!primeraCompra.has(k) || v.fecha < primeraCompra.get(k)!) primeraCompra.set(k, v.fecha);
    }
  const enPeriodo = new Set(brutas.map((v) => cliente(v).toLowerCase()));

  const semanas: Reporte["semanas"] = [];
  for (let s = monday(desde); s <= hasta; s = addDays(s, 7)) {
    const xs = vs.filter((v) => monday(v.fecha) === s);
    semanas.push({ semana: s, ventas: r2(sum(xs, totalVenta)), ganancia: r2(sum(xs, totalVenta) - sum(xs, costoVenta)) });
  }

  const ultimaVenta = new Map<string, string>();
  for (const v of d.ventas)
    if (v.cantidad > 0 && v.fecha <= hasta && (!ultimaVenta.has(v.codigo) || v.fecha > ultimaVenta.get(v.codigo)!))
      ultimaVenta.set(v.codigo, v.fecha);
  const dormidos = stockDe(d)
    .filter((s) => s.producto.activo && s.stock > 0)
    .map((s) => {
      const u = ultimaVenta.get(s.producto.codigo);
      return { producto: s.producto, stock: s.stock, capital: s.valor, dias: u ? daysBetween(u, hasta) : null };
    })
    .filter((x) => x.dias === null || x.dias >= diasDormido)
    .sort((a, b) => b.capital - a.capital);

  return {
    desde,
    hasta,
    ventas,
    costo,
    ganancia,
    margen: ventas > 0 ? ganancia / ventas : 0,
    piezas: sum(vs, (v) => v.cantidad),
    compras,
    ticket: compras ? r2(sum(brutas, totalVenta) / compras) : 0,
    devueltas,
    montoDevuelto: r2(-sum(devs, totalVenta)),
    tasaDevolucion: piezasBrutas ? devueltas / piezasBrutas : 0,
    clientes: enPeriodo.size,
    clientesNuevos: [...enPeriodo].filter((k) => (primeraCompra.get(k) ?? "") >= desde).length,
    productos: agrupar(vs, (v) => v.codigo, nombreDe),
    categorias: agrupar(vs, (v) => prod.get(v.codigo)?.categoria || "Otro", (k) => k),
    clientesTop: agrupar(vs, (v) => cliente(v), (k) => k).sort((a, b) => b.ventas - a.ventas),
    canales: agrupar(vs, (v) => v.canal || "Otro", (k) => k).sort((a, b) => b.ventas - a.ventas),
    semanas,
    dormidos,
  };
}
