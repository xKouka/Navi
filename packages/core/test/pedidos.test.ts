import { describe, expect, it } from "vitest";
import seed from "../../../apps/web/src/data/demo.json";
import { migrarPedidos, pedidosDe, stockDe, type Compra, type Datos, type Pedido } from "../src";

const base = seed as unknown as Omit<Datos, "pedidos">;

describe("pedidos", () => {
  it("junta las compras viejas en un solo pedido recibido", () => {
    const d = migrarPedidos(base);
    expect(d.pedidos).toHaveLength(1);
    const [r] = pedidosDe(d);
    expect(r.pedido.recibidoEl).toBe("2026-11-16");
    expect(r.pedido.pagadoEn).toBe("Bs");
    expect(r.modelos).toBe(base.compras.length);
    expect(r.piezas).toBe(base.compras.reduce((s, c) => s + c.cantidad, 0));
    expect(r.total).toBeCloseTo(base.compras.reduce((s, c) => s + c.cantidad * c.costo, 0), 2);
    // migrar dos veces no cambia nada
    expect(migrarPedidos(d)).toBe(d);
  });

  it("el stock no cambia al migrar", () => {
    const antes = stockDe(base);
    const despues = stockDe(migrarPedidos(base));
    expect(despues.map((s) => s.stock)).toEqual(antes.map((s) => s.stock));
    expect(despues.every((s) => s.enCamino === 0)).toBe(true);
  });

  it("un pedido en camino no suma al stock hasta que llega", () => {
    const d = migrarPedidos(base);
    const p: Pedido = { id: "p-nuevo", fecha: "2026-12-10", proveedor: "Proveedor Demo", pagadoEn: "Bs", tasa: 938.4, gastoEnvio: null, recibidoEl: null, notas: "" };
    const linea: Compra = { id: "l1", fecha: "2026-12-10", proveedor: p.proveedor, codigo: "NAV-JUE-001", cantidad: 3, costo: 2.6, tasa: 938.4, notas: "", pedido: p.id };
    const conPedido = { ...d, pedidos: [...d.pedidos, p], compras: [...d.compras, linea] };
    const antes = stockDe(d).find((s) => s.producto.codigo === "NAV-JUE-001")!;
    const enCamino = stockDe(conPedido).find((s) => s.producto.codigo === "NAV-JUE-001")!;
    expect(enCamino.stock).toBe(antes.stock);
    expect(enCamino.enCamino).toBe(3);
    const recibido = { ...conPedido, pedidos: conPedido.pedidos.map((x) => (x.id === p.id ? { ...x, recibidoEl: "2026-12-12" } : x)) };
    const llego = stockDe(recibido).find((s) => s.producto.codigo === "NAV-JUE-001")!;
    expect(llego.stock).toBe(antes.stock + 3);
    expect(llego.enCamino).toBe(0);
    expect(pedidosDe(conPedido)[0].pedido.id).toBe("p-nuevo");
  });
});
