import { describe, expect, it } from "vitest";
import {
  AJUSTES_INICIALES, crearDevolucion, crearVentas, devolviblesDe, diferenciaDe, fiadosDe, registrarAbono,
  reporteDe, resumenCompra, semanasDe, stockDe, clientasDe, type Datos, type Producto,
} from "../src";

const prod = (codigo: string, precio: number, costo = 2, stockInicial = 5): Producto => ({
  codigo, categoria: "Aretes", descripcion: codigo, color: "", material: "", proveedor: "", costo, precio, stockInicial, stockMinimo: null, foto: null, activo: true,
});
const ajustes = { ...AJUSTES_INICIALES, bolsa: 0, impresion: 0, tasaHoy: 100 };
const base = (): Datos => ({ productos: [prod("A", 10), prod("B", 15, 4)], ventas: [], compras: [], pedidos: [], gastos: [], abonos: [], cierres: [], clientes: [], proveedores: [], ajustes });

describe("devoluciones", () => {
  it("devolver devuelve la pieza al stock y resta el dinero en la semana de la devolución", () => {
    const d = base();
    d.ventas = crearVentas({ fecha: "2026-12-01", cliente: "Ana", lineas: [{ codigo: "A", cantidad: 2 }], metodo: "Pago móvil (Bs)", tasa: 90, fiado: false }, d.productos, ajustes);
    const filas = crearDevolucion(d, { ventaId: d.ventas[0].id, cantidad: 1, fecha: "2026-12-09", metodo: "Pago móvil (Bs)", tasa: 100 });
    expect(filas).toHaveLength(1);
    expect(diferenciaDe(filas)).toBe(-10);
    d.ventas.push(...filas);
    expect(stockDe(d).find((s) => s.producto.codigo === "A")!.stock).toBe(4);
    expect(devolviblesDe(d.ventas, d.ventas[0])).toBe(1);
    const ss = semanasDe(d, "2026-12-09");
    expect(ss.at(-1)!.ventasCobradas).toBe(-10);
    expect(ss.at(-1)!.costoVendido).toBe(-2);
    expect(ss.at(-1)!.entroBs).toBe(-1000);
    expect(() => crearDevolucion(d, { ventaId: d.ventas[0].id, cantidad: 2, fecha: "2026-12-09", metodo: null, tasa: 100 })).toThrow();
  });

  it("un cambio cobra solo la diferencia", () => {
    const d = base();
    d.ventas = crearVentas({ fecha: "2026-12-01", cliente: "Ana", lineas: [{ codigo: "A", cantidad: 1 }], metodo: "Efectivo ($)", tasa: 0, fiado: false }, d.productos, ajustes);
    const filas = crearDevolucion(d, { ventaId: d.ventas[0].id, cantidad: 1, fecha: "2026-12-02", metodo: "Efectivo ($)", tasa: 100, cambio: [{ codigo: "B", cantidad: 1 }] });
    expect(filas).toHaveLength(2);
    expect(diferenciaDe(filas)).toBe(5);
    d.ventas.push(...filas);
    const s = stockDe(d);
    expect(s.find((x) => x.producto.codigo === "A")!.stock).toBe(5);
    expect(s.find((x) => x.producto.codigo === "B")!.stock).toBe(4);
    expect(clientasDe(d, "2026-12-02")[0].compras).toBe(2);
    expect(resumenCompra(filas, d.productos, { tasa: 100 })).toContain("Total: $5.00");
  });

  it("devolver algo fiado baja la deuda, y si devuelve todo deja de deber", () => {
    const d = base();
    d.ventas = crearVentas({ fecha: "2026-12-01", cliente: "Bea", lineas: [{ codigo: "A", cantidad: 1 }, { codigo: "B", cantidad: 1 }], metodo: null, tasa: 0, fiado: true }, d.productos, ajustes);
    d.ventas.push(...crearDevolucion(d, { ventaId: d.ventas[1].id, cantidad: 1, fecha: "2026-12-03", metodo: "Efectivo ($)", tasa: 100 }));
    const deuda = fiadosDe(d, "2026-12-03")[0];
    expect(deuda.total).toBe(10);
    expect(deuda.ventas.at(-1)!.metodo).toBeNull();
    // Al saldar con el abono, la devolución también pasa a pagada y el cierre cuenta solo lo que entró.
    const r = registrarAbono(d, { cliente: "Bea", monto: 10, fecha: "2026-12-05", metodo: "Efectivo ($)", tasa: 100 });
    expect(r.saldada).toBe(true);
    d.ventas = d.ventas.map((v) => r.ventasPagadas.find((x) => x.id === v.id) ?? v);
    expect(semanasDe(d, "2026-12-05").at(-1)!.ventasCobradas).toBe(10);
    d.ventas.push(...crearDevolucion(d, { ventaId: d.ventas[0].id, cantidad: 1, fecha: "2026-12-06", metodo: "Efectivo ($)", tasa: 100 }));
    expect(fiadosDe(d, "2026-12-06")).toHaveLength(0);
  });

  it("los reportes cuentan devoluciones y productos parados", () => {
    const d = base();
    d.ventas = crearVentas({ fecha: "2026-12-01", cliente: "Ana", lineas: [{ codigo: "A", cantidad: 2 }], metodo: "Efectivo ($)", tasa: 0, fiado: false }, d.productos, ajustes);
    d.ventas.push(...crearDevolucion(d, { ventaId: d.ventas[0].id, cantidad: 1, fecha: "2026-12-02", metodo: "Efectivo ($)", tasa: 0 }));
    const r = reporteDe(d, "2026-12-01", "2026-12-15");
    expect(r.ventas).toBe(10);
    expect(r.ganancia).toBe(8);
    expect(r.devueltas).toBe(1);
    expect(r.tasaDevolucion).toBe(0.5);
    expect(r.compras).toBe(1);
    expect(r.ticket).toBe(20);
    expect(r.productos[0]).toMatchObject({ clave: "A", piezas: 1, devueltas: 1 });
    expect(r.dormidos.map((x) => x.producto.codigo)).toEqual(["B"]);
  });
});
