import { describe, expect, it } from "vitest";
import {
  AJUSTES_INICIALES, crearDevolucion, crearVentas, fiadosDe, registrarAbono, saldarSiCubre, semanasDe,
  type Datos, type Producto,
} from "../src";

const prod = (codigo: string, precio: number): Producto => ({
  codigo, categoria: "Aretes", descripcion: codigo, color: "", material: "", proveedor: "", costo: 2, precio, stockInicial: 5, stockMinimo: null, foto: null, activo: true,
});
const ajustes = { ...AJUSTES_INICIALES, bolsa: 0, impresion: 0, tasaHoy: 100 };
const base = (): Datos => ({ productos: [prod("A", 10)], ventas: [], compras: [], pedidos: [], gastos: [], abonos: [], cierres: [], clientes: [], proveedores: [], ajustes });
const fiar = (d: Datos, cliente: string, cantidad: number, fecha = "2026-12-01") =>
  d.ventas.push(...crearVentas({ fecha, cliente, lineas: [{ codigo: "A", cantidad }], metodo: null, tasa: 0, fiado: true }, d.productos, ajustes));
const abonar = (d: Datos, a: Parameters<typeof registrarAbono>[1]) => {
  const r = registrarAbono(d, a);
  d.abonos = d.abonos.map((x) => r.abonosSaldados.find((y) => y.id === x.id) ?? x).concat(r.abono);
  d.ventas = d.ventas.map((v) => r.ventasPagadas.find((y) => y.id === v.id) ?? v);
  return r;
};

describe("revisión: abonos y cierre", () => {
  it("cada abono entra al cierre de su semana con su método y su tasa", () => {
    const d = base();
    fiar(d, "Ana", 2); // $20
    abonar(d, { cliente: "Ana", monto: 15, fecha: "2026-12-02", metodo: "Efectivo ($)", tasa: 0 });
    abonar(d, { cliente: "Ana", monto: 5, fecha: "2026-12-15", metodo: "Pago móvil (Bs)", tasa: 50 });
    const ss = semanasDe(d, "2026-12-15");
    const s1 = ss.find((s) => s.semana === "2026-11-30")!;
    const s3 = ss.find((s) => s.semana === "2026-12-14")!;
    expect(s1.entroUsd).toBe(15);
    expect(s3.entroBs).toBe(250);
    expect(s3.entroUsd).toBe(0);
    expect(s3.bsDeberia).toBe(250);
    // La venta (y su ganancia) cuenta cuando se saldó.
    expect(s3.ventasCobradas).toBe(20);
    expect(fiadosDe(d, "2026-12-15")).toHaveLength(0);
  });

  it("si una devolución deja la deuda cubierta por lo abonado, se salda y avisa lo que sobra", () => {
    const d = base();
    fiar(d, "Ana", 2);
    abonar(d, { cliente: "Ana", monto: 12, fecha: "2026-12-02", metodo: "Efectivo ($)", tasa: 0 });
    d.ventas.push(...crearDevolucion(d, { ventaId: d.ventas[0].id, cantidad: 1, fecha: "2026-12-03", metodo: null, tasa: 100 }));
    expect(fiadosDe(d, "2026-12-03")[0].falta).toBe(0);
    const r = saldarSiCubre(d, "Ana", "2026-12-03")!;
    expect(r.sobra).toBe(2);
    expect(r.ventas.every((v) => v.estado === "Pagado" && v.metodo === null)).toBe(true);
    expect(r.abonos.every((a) => a.saldado)).toBe(true);
  });

  it("«Ana» y «ana» son la misma deuda", () => {
    const d = base();
    fiar(d, "Ana", 1);
    fiar(d, "ana ", 2, "2026-12-02");
    const deudas = fiadosDe(d, "2026-12-03");
    expect(deudas).toHaveLength(1);
    expect(deudas[0].cliente).toBe("Ana");
    expect(deudas[0].total).toBe(30);
    const r = abonar(d, { cliente: "ANA", monto: 30, fecha: "2026-12-03", metodo: "Efectivo ($)", tasa: 0 });
    expect(r.saldada).toBe(true);
    expect(fiadosDe(d, "2026-12-03")).toHaveLength(0);
  });

  it("una venta saldada nunca queda cobrada antes de venderse", () => {
    const d = base();
    fiar(d, "Ana", 1, "2026-12-08");
    abonar(d, { cliente: "Ana", monto: 10, fecha: "2026-12-10", metodo: "Efectivo ($)", tasa: 0 });
    expect(d.ventas[0].cobradoEl).toBe("2026-12-10");
  });

  it("la devolución no copia la captura del pago original", () => {
    const d = base();
    d.ventas = crearVentas({ fecha: "2026-12-01", cliente: "Ana", lineas: [{ codigo: "A", cantidad: 1 }], metodo: "Pago móvil (Bs)", tasa: 90, fiado: false, comprobante: "2026-12/x.jpg" }, d.productos, ajustes);
    const [dev] = crearDevolucion(d, { ventaId: d.ventas[0].id, cantidad: 1, fecha: "2026-12-02", metodo: "Efectivo ($)", tasa: 100 });
    expect(dev.comprobante).toBeNull();
  });
});

import { parseMonto } from "../src";
describe("parseMonto", () => {
  it("lee montos escritos de varias formas", () => {
    expect(parseMonto("1.234,56")).toBe(1234.56);
    expect(parseMonto("1,234.56")).toBe(1234.56);
    expect(parseMonto("939,32")).toBe(939.32);
    expect(parseMonto("939.32")).toBe(939.32);
    expect(parseMonto("Bs 69.284,34")).toBe(69284.34);
    expect(parseMonto("4567,89")).toBe(4567.89);
    expect(parseMonto("1.234.567")).toBe(1234567);
    expect(parseMonto("")).toBe(0);
  });
});
