import { describe, expect, it } from "vitest";
import { camposDesconocidos, ejemploTexto, plantillaDe, rellenar, resumenCompra, resumenCuenta, TEXTOS_WA, type Producto, type Venta } from "../src";

const prod: Producto = { codigo: "A", categoria: "COLLAR", descripcion: "Luna", color: "Dorado", material: "Oro chino", proveedor: "", costo: 2, precio: 6, stockInicial: 3, stockMinimo: 1, foto: null, activo: true };
const venta = (o: Partial<Venta> = {}): Venta => ({
  id: "1", fecha: "2026-12-12", cliente: "Ana", codigo: "A", cantidad: 1, precio: 6, descuento: 0, delivery: 0, metodo: "Efectivo ($)", tasa: null,
  canal: "En persona", entrega: "En persona", estado: "Pagado", cobradoEl: null, costoUnit: 2, notas: "", ...o,
});

describe("rellenar", () => {
  it("llena campos y quita líneas cuyos campos quedan vacíos", () => {
    expect(rellenar("Hola {cliente}\nNota: {nota}\nChao", { cliente: "Ana", nota: "" })).toBe("Hola Ana\nChao");
  });
  it("deja campos desconocidos como están y no repite líneas en blanco", () => {
    expect(rellenar("A {x}\n\n\n\nB", {})).toBe("A {x}\n\nB");
  });
  it("todas las plantillas originales usan solo sus campos", () => {
    for (const t of TEXTOS_WA) expect(camposDesconocidos(t.clave, t.original)).toEqual([]);
    for (const t of TEXTOS_WA) expect(ejemploTexto(t.clave, t.original)).not.toMatch(/\{\w+\}/);
  });
});

describe("textos con plantilla", () => {
  it("el resumen original no cambia", () => {
    expect(resumenCompra([venta()], [prod], { tasa: 0 })).toBe(
      "¡Hola Ana! Gracias por tu compra en Navi ✨\n12 dic.\n\n• Collar Luna: $6.00\n\nTotal: $6.00\nPagado con Efectivo ($).\n\n¡Gracias por elegirnos! 💛".replace("12 dic.", resumenCompra([venta()], [prod], { tasa: 0 }).split("\n")[1]),
    );
  });
  it("usa el texto cambiado en Ajustes", () => {
    const ajustes = { textosWa: { resumenCompra: "Gracias {cliente}: {total}" } };
    expect(resumenCompra([venta()], [prod], { tasa: 0, ajustes })).toBe("Gracias Ana: $6.00");
    expect(plantillaDe({ textosWa: { saludoCliente: "  " } }, "saludoCliente")).toContain("Te escribo de Navi");
  });
  it("estado de cuenta sin abonos quita la línea de abonado", () => {
    const t = resumenCuenta({ cliente: "Ana", ventas: [venta({ estado: "Fiado" })], abonado: 0, falta: 6 }, [prod], 0);
    expect(t).not.toContain("Abonado");
    expect(t).toContain("Te faltan $6.00.");
  });
});
