import {
  GASTOS_FUERA_DEL_CIERRE,
  type Abono,
  type Ajustes,
  type Cierre,
  type Cliente,
  type Compra,
  type Datos,
  type EstadoStock,
  type Gasto,
  type Producto,
  type Venta,
} from "./types";
import { addDays, daysBetween, monday, monedaDe, r2, sum } from "./util";

/* ---------- ventas ---------- */

export const totalVenta = (v: Venta) => r2(v.cantidad * v.precio - (v.descuento || 0) + (v.delivery || 0));
export const totalBsVenta = (v: Venta) =>
  monedaDe(v.metodo) === "Bs" && v.tasa ? totalVenta(v) * v.tasa : 0;
export const costoVenta = (v: Venta) => v.costoUnit * v.cantidad;
export const gananciaVenta = (v: Venta) => r2(totalVenta(v) - costoVenta(v));
/** El día que cuenta para el cierre. Las ventas fiadas todavía no tienen. */
export const fechaCobro = (v: Venta) => (v.estado === "Pagado" ? v.cobradoEl || v.fecha : null);
export const empaque = (a: Ajustes) => r2(a.bolsa + a.impresion);

/* ---------- stock ---------- */

export interface StockProducto {
  producto: Producto;
  entradas: number;
  vendidas: number;
  stock: number;
  /** Piezas de pedidos que todavía no llegan. */
  enCamino: number;
  minimo: number;
  estado: EstadoStock;
  valor: number;
}

export function stockDe(d: Pick<Datos, "productos" | "ventas" | "compras" | "ajustes"> & { pedidos?: Datos["pedidos"] }): StockProducto[] {
  const entradas = new Map<string, number>();
  const camino = new Map<string, number>();
  const vendidas = new Map<string, number>();
  const pendientes = new Set((d.pedidos ?? []).filter((p) => !p.recibidoEl).map((p) => p.id));
  for (const c of d.compras) {
    const m = c.pedido && pendientes.has(c.pedido) ? camino : entradas;
    m.set(c.codigo, (m.get(c.codigo) || 0) + c.cantidad);
  }
  for (const v of d.ventas) vendidas.set(v.codigo, (vendidas.get(v.codigo) || 0) + v.cantidad);
  return d.productos.map((p) => {
    const e = entradas.get(p.codigo) || 0;
    const s = vendidas.get(p.codigo) || 0;
    const stock = p.stockInicial + e - s;
    const minimo = p.stockMinimo ?? d.ajustes.stockMin;
    const estado: EstadoStock = stock <= 0 ? "Agotado" : stock <= minimo ? "Reponer" : "OK";
    return { producto: p, entradas: e, vendidas: s, stock, enCamino: camino.get(p.codigo) || 0, minimo, estado, valor: r2(Math.max(0, stock) * p.costo) };
  });
}

/* ---------- fiados ---------- */

export interface DeudaClienta {
  cliente: string;
  ventas: Venta[];
  piezas: number;
  total: number;
  abonos: Abono[];
  abonado: number;
  falta: number;
  /** Fecha de la venta fiada más vieja. */
  desde: string;
  dias: number;
}

export type Antiguedad = "semana" | "dos" | "vieja";
export const antiguedad = (dias: number): Antiguedad => (dias < 7 ? "semana" : dias <= 14 ? "dos" : "vieja");

/** Un abono cuenta si no está saldado y es del mismo día o posterior a la deuda más vieja (o no tiene fecha). */
export function fiadosDe(d: Pick<Datos, "ventas" | "abonos">, hoy: string): DeudaClienta[] {
  // "Ana" y "ana " son la misma persona: se agrupa sin mayúsculas ni espacios y se muestra el primer nombre escrito.
  const porCliente = new Map<string, Venta[]>();
  for (const v of d.ventas) {
    if (v.estado !== "Fiado" || !v.cliente.trim()) continue;
    const k = v.cliente.trim().toLowerCase();
    porCliente.set(k, [...(porCliente.get(k) || []), v]);
  }
  const out: DeudaClienta[] = [];
  for (const [clave, ventas] of porCliente) {
    const cliente = [...ventas].sort((a, b) => a.fecha.localeCompare(b.fecha))[0].cliente.trim();
    const compras = ventas.filter((v) => v.cantidad > 0);
    const desde = (compras.length ? compras : ventas).map((v) => v.fecha).sort()[0];
    const abonos = d.abonos.filter(
      (a) => !a.saldado && a.cliente.trim().toLowerCase() === clave && (!a.fecha || a.fecha >= desde),
    );
    const total = r2(sum(ventas, totalVenta));
    // Si devolvió todo lo fiado, ya no debe nada.
    if (total <= 0.004) continue;
    const abonado = r2(sum(abonos, (a) => a.monto));
    out.push({
      cliente,
      ventas,
      piezas: sum(ventas, (v) => v.cantidad),
      total,
      abonos,
      abonado,
      falta: r2(Math.max(0, total - abonado)),
      desde,
      dias: daysBetween(desde, hoy),
    });
  }
  return out.sort((a, b) => a.desde.localeCompare(b.desde) || b.falta - a.falta);
}

/* ---------- cierre semanal ---------- */

export interface Semana {
  semana: string;
  ventasCobradas: number;
  piezas: number;
  entroBs: number;
  entroUsd: number;
  entroUsdt: number;
  compras: number;
  comprasBs: number;
  gastos: number;
  gastosCierre: number;
  gastosBs: number;
  costoVendido: number;
  bsAUsdt: number;
  perdidaCambio: number;
  ganancia: number;
  reponer: number;
  crecimiento: number;
  sueldoCadaUno: number;
  colchon: number;
  /** Saldo acumulado de Bs que debería haber en el banco al cerrar la semana. */
  bsDeberia: number;
  bsEnBanco: number | null;
  diferencia: number | null;
  cierre: Cierre | null;
}

const enSemana = (fecha: string | null, semana: string) => !!fecha && monday(fecha) === semana;
const compraTotal = (c: Compra) => r2(c.cantidad * c.costo);
const compraBs = (c: Compra) => (c.tasa ? r2(compraTotal(c) * c.tasa) : 0);
const gastoUsd = (g: Gasto) => (g.pagadoEn === "Bs" ? (g.tasa ? r2(g.monto / g.tasa) : 0) : g.monto);

/** Todas las semanas desde la primera con movimiento hasta la de `hasta`, con el saldo de Bs acumulado. */
export function semanasDe(d: Datos, hasta: string): Semana[] {
  const fechas = [
    ...d.ventas.map(fechaCobro).filter((x): x is string => !!x),
    ...d.compras.map((c) => c.fecha),
    ...d.gastos.map((g) => g.fecha),
    ...d.abonos.map((a) => a.fecha).filter((x): x is string => !!x),
  ].sort();
  if (!fechas.length) return [];
  const out: Semana[] = [];
  let saldo = 0;
  const ultima = monday(hasta);
  for (let s = monday(fechas[0]); s <= ultima; s = addDays(s, 7)) {
    const vs = d.ventas.filter((v) => enSemana(fechaCobro(v), s));
    const cs = d.compras.filter((c) => enSemana(c.fecha, s));
    const gs = d.gastos.filter((g) => enSemana(g.fecha, s));
    // Los abonos son dinero que entró esa semana, aunque la deuda todavía no esté saldada.
    const as = d.abonos.filter((a) => enSemana(a.fecha, s));
    const abonoEn = (m: string) => r2(sum(as.filter((a) => monedaDe(a.metodo) === m), (a) => a.monto));
    const cierre = d.cierres.find((c) => c.semana === s) || null;
    const ventasCobradas = r2(sum(vs, totalVenta));
    const costoVendido = r2(sum(vs, costoVenta));
    const entroBs = r2(sum(vs, totalBsVenta) + sum(as.filter((a) => monedaDe(a.metodo) === "Bs" && a.tasa), (a) => a.monto * (a.tasa || 0)));
    const comprasBs = r2(sum(cs, compraBs));
    const gastosBs = r2(sum(gs.filter((g) => g.pagadoEn === "Bs"), (g) => g.monto));
    const gastosCierre = r2(sum(gs.filter((g) => !GASTOS_FUERA_DEL_CIERRE.includes(g.tipo)), gastoUsd));
    const bsAUsdt = cierre?.bsAUsdt || 0;
    const perdidaCambio =
      bsAUsdt && cierre?.tasaCambio && cierre.usdtRecibidos != null
        ? r2(Math.max(0, bsAUsdt / cierre.tasaCambio - cierre.usdtRecibidos))
        : 0;
    const ganancia = r2(ventasCobradas - costoVendido - gastosCierre - perdidaCambio);
    const g = Math.max(0, ganancia);
    saldo = r2(saldo + entroBs - comprasBs - gastosBs - bsAUsdt);
    const bsEnBanco = cierre?.bsEnBanco ?? null;
    out.push({
      semana: s,
      ventasCobradas,
      piezas: sum(vs, (v) => v.cantidad),
      entroBs,
      entroUsd: r2(sum(vs.filter((v) => monedaDe(v.metodo) === "$"), totalVenta) + abonoEn("$")),
      entroUsdt: r2(sum(vs.filter((v) => monedaDe(v.metodo) === "USDT"), totalVenta) + abonoEn("USDT")),
      compras: r2(sum(cs, compraTotal)),
      comprasBs,
      gastos: r2(sum(gs, gastoUsd)),
      gastosCierre,
      gastosBs,
      costoVendido,
      bsAUsdt,
      perdidaCambio,
      ganancia,
      reponer: costoVendido,
      crecimiento: r2(g * d.ajustes.crec),
      sueldoCadaUno: r2((g * d.ajustes.sueldo) / Math.max(1, d.ajustes.personas)),
      colchon: r2(g * d.ajustes.colchon),
      bsDeberia: saldo,
      bsEnBanco,
      diferencia: bsEnBanco == null ? null : r2(bsEnBanco - saldo),
      cierre,
    });
  }
  return out;
}

/* ---------- cuentas (reparto 50/30/20) ---------- */

export interface Reparto {
  semanas: number;
  /** Semanas con pérdida: no reparten nada. */
  conPerdida: number;
  cobrado: number;
  costoVendido: number;
  gastos: number;
  perdidaCambio: number;
  /** Ganancia neta del período (puede ser negativa). */
  ganancia: number;
  /** Lo que de verdad se reparte: la suma de las ganancias positivas de cada semana. */
  repartible: number;
  reponer: number;
  /** Lo que se pagó en pedidos al proveedor en el período. */
  compras: number;
  crecimiento: number;
  sueldo: number;
  sueldoCadaUno: number;
  colchon: number;
}

/** Suma el reparto de varias semanas. El 50/30/20 se hace semana a semana, al cerrar, así que se suman esos montos. */
export function repartoDe(ss: readonly Semana[], personas: number): Reparto {
  const sueldoCadaUno = r2(sum(ss, (s) => s.sueldoCadaUno));
  return {
    semanas: ss.length,
    conPerdida: ss.filter((s) => s.ganancia < 0).length,
    cobrado: r2(sum(ss, (s) => s.ventasCobradas)),
    costoVendido: r2(sum(ss, (s) => s.costoVendido)),
    gastos: r2(sum(ss, (s) => s.gastosCierre)),
    perdidaCambio: r2(sum(ss, (s) => s.perdidaCambio)),
    ganancia: r2(sum(ss, (s) => s.ganancia)),
    repartible: r2(sum(ss, (s) => Math.max(0, s.ganancia))),
    reponer: r2(sum(ss, (s) => s.reponer)),
    compras: r2(sum(ss, (s) => s.compras)),
    crecimiento: r2(sum(ss, (s) => s.crecimiento)),
    sueldo: r2(sueldoCadaUno * Math.max(1, personas)),
    sueldoCadaUno,
    colchon: r2(sum(ss, (s) => s.colchon)),
  };
}

/* ---------- registro de clientas ---------- */

export interface FichaClienta {
  cliente: Cliente;
  /** Días distintos en que compró. */
  compras: number;
  piezas: number;
  gastado: number;
  debe: number;
  primera: string | null;
  ultima: string | null;
  /** Días desde la última compra. */
  sinComprar: number | null;
}

/** Una fila por clienta: las anotadas y las que solo aparecen en ventas. */
export function clientasDe(d: Pick<Datos, "clientes" | "ventas" | "abonos">, hoy: string): FichaClienta[] {
  const deudas = new Map(fiadosDe(d, hoy).map((x) => [x.cliente.toLowerCase(), x.falta]));
  const porNombre = new Map<string, Cliente>();
  for (const c of d.clientes) porNombre.set(c.nombre.toLowerCase(), c);
  for (const v of d.ventas) {
    const k = v.cliente.trim().toLowerCase();
    if (k && !porNombre.has(k)) porNombre.set(k, { nombre: v.cliente.trim(), telefono: null });
  }
  return [...porNombre.entries()]
    .map(([k, cliente]) => {
      const vs = d.ventas.filter((v) => v.cliente.trim().toLowerCase() === k);
      // Las devoluciones restan piezas y dinero, pero no cuentan como un día de compra.
      const fechas = vs.filter((v) => v.cantidad > 0).map((v) => v.fecha).sort();
      const ultima = fechas.at(-1) ?? null;
      return {
        cliente,
        compras: new Set(fechas).size,
        piezas: sum(vs, (v) => v.cantidad),
        gastado: r2(sum(vs, totalVenta)),
        debe: deudas.get(k) ?? 0,
        primera: fechas[0] ?? null,
        ultima,
        sinComprar: ultima ? daysBetween(ultima, hoy) : null,
      };
    })
    .sort((a, b) => a.cliente.nombre.localeCompare(b.cliente.nombre, "es"));
}
