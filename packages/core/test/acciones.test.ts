import { describe, expect, it } from "vitest";
import seed from "../../../apps/web/src/data/demo.json";
import { crearVentas, fiadosDe, registrarAbono, semanasDe, type Datos } from "../src";

const d = seed as unknown as Datos;

describe("crearVentas", () => {
  it("una fila por pieza, con empaque en el costo", () => {
    const vs = crearVentas(
      { fecha: "2026-12-10", cliente: " Sofía ", lineas: [{ codigo: "NAV-COL-004", cantidad: 1 }, { codigo: "NAV-ANI-005", cantidad: 2 }], metodo: "Pago móvil (Bs)", tasa: 919.82, fiado: false },
      d.productos, d.ajustes,
    );
    expect(vs).toHaveLength(2);
    expect(vs[0]).toMatchObject({ cliente: "Sofía", estado: "Pagado", cobradoEl: "2026-12-10", tasa: 919.82 });
    expect(vs[0].costoUnit).toBeCloseTo(2.88478, 4);
    expect(vs[1].cantidad).toBe(2);
  });
  it("fiado: sin método, sin tasa, sin fecha de cobro", () => {
    const [v] = crearVentas({ fecha: "2026-12-10", cliente: "Ana", lineas: [{ codigo: "NAV-COL-004", cantidad: 1 }], metodo: "Pago móvil (Bs)", tasa: 919.82, fiado: true }, d.productos, d.ajustes);
    expect(v).toMatchObject({ estado: "Fiado", metodo: null, tasa: null, cobradoEl: null });
  });
  it("en dólares no guarda tasa", () => {
    const [v] = crearVentas({ fecha: "2026-12-10", cliente: "Ana", lineas: [{ codigo: "NAV-COL-004", cantidad: 1 }], metodo: "Zelle ($)", tasa: 919.82, fiado: false }, d.productos, d.ajustes);
    expect(v.tasa).toBeNull();
  });
});

describe("registrarAbono", () => {
  it("abono parcial no salda", () => {
    const r = registrarAbono(d, { cliente: "Laura", monto: 10, fecha: "2026-12-10", metodo: "Pago móvil (Bs)", tasa: 919.82 });
    expect(r.saldada).toBe(false);
    expect(fiadosDe({ ventas: d.ventas, abonos: [...d.abonos, r.abono] }, "2026-12-10").find((x) => x.cliente === "Laura")!.falta).toBe(12.5);
  });
  it("el abono que completa la deuda marca las ventas como pagadas y entran al cierre", () => {
    const r = registrarAbono(d, { cliente: "Carla", monto: 16, fecha: "2026-12-10", metodo: "Pago móvil (Bs)", tasa: 919.82 });
    expect(r.saldada).toBe(true);
    expect(r.ventasPagadas).toHaveLength(7);
    expect(r.abonosSaldados).toHaveLength(1);
    const ventas = d.ventas.map((v) => r.ventasPagadas.find((p) => p.id === v.id) || v);
    const abonos = [...d.abonos.map((a) => r.abonosSaldados.find((s) => s.id === a.id) || a), r.abono];
    const nuevo = { ...d, ventas, abonos };
    expect(fiadosDe(nuevo, "2026-12-10").find((x) => x.cliente === "Carla")).toBeUndefined();
    expect(semanasDe(nuevo, "2026-12-10").at(-1)!.ventasCobradas).toBeCloseTo(2.5 + 32, 2);
  });
});
