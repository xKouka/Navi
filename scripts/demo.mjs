// Datos inventados para probar la app en modo local (NEXT_PUBLIC_NAVI_LOCAL=1) y para las pruebas.
// No son datos reales: los datos del negocio viven solo en Supabase.
// Uso: npm run demo  →  escribe apps/web/src/data/demo.json
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROV = "Proveedor Demo";
const ajustes = { tasaHoy: 920, crec: 0.5, sueldo: 0.3, colchon: 0.2, personas: 2, stockMin: 1, bolsa: 0.05, impresion: 0.23478 };
const empaque = ajustes.bolsa + ajustes.impresion;

const P = (codigo, categoria, descripcion, color, costo, precio, stockInicial) => ({
  codigo, categoria, descripcion, color, material: "Acero", proveedor: PROV, costo, precio, stockInicial, stockMinimo: null, foto: null, activo: true,
});
const productos = [
  P("NAV-COL-001", "COLLAR", "Collar luna", "Dorado", 2.6, 6, 2),
  P("NAV-COL-002", "COLLAR", "Collar perla", "Plateado", 2.6, 6, 2),
  P("NAV-COL-003", "COLLAR", "Collar trébol", "Dorado", 3, 7, 1),
  P("NAV-COL-004", "COLLAR", "Collar corazón", "Dorado", 2.6, 6, 3),
  P("NAV-ANI-001", "ANILLO", "Anillo trenzado", "Dorado", 1.5, 4, 3),
  P("NAV-ANI-002", "ANILLO", "Anillo ola", "Plateado", 1.5, 4, 2),
  P("NAV-ANI-003", "ANILLO", "Anillo piedra", "Dorado", 1.8, 4.5, 2),
  P("NAV-ANI-004", "ANILLO", "Anillo doble", "Plateado", 1.5, 4, 1),
  P("NAV-ANI-005", "ANILLO", "Anillo flor", "Dorado", 1.2, 3.5, 4),
  P("NAV-ARE-001", "ARETES", "Aretes aro", "Dorado", 1, 2.5, 4),
  P("NAV-ARE-002", "ARETES", "Aretes gota", "Plateado", 1.2, 3, 3),
  P("NAV-PUL-001", "PULSERA", "Pulsera eslabón", "Dorado", 2, 5, 2),
  P("NAV-JUE-001", "JUEGO", "Juego estrella", "Dorado", 2.6, 6, 1),
];
const prod = Object.fromEntries(productos.map((p) => [p.codigo, p]));

// Un pedido viejo, ya recibido, con una línea por producto.
const pedidos = [{ id: "ped-2026-11-16-1", fecha: "2026-11-16", proveedor: PROV, pagadoEn: "Bs", tasa: 915, gastoEnvio: null, recibidoEl: "2026-11-16", notas: "" }];
const compras = productos.map((p, i) => ({
  id: `c-${String(i + 1).padStart(4, "0")}`, fecha: "2026-11-16", proveedor: PROV, codigo: p.codigo, cantidad: 2, costo: p.costo, tasa: 915, notas: "", pedido: pedidos[0].id,
}));

let n = 0;
const V = (fecha, cliente, codigo, { precio, estado = "Pagado", metodo = "Pago móvil (Bs)", tasa = 915, cobradoEl = fecha } = {}) => {
  const fiado = estado === "Fiado";
  const bs = !fiado && metodo.includes("Bs");
  return {
    id: `v-${String(++n).padStart(4, "0")}`, fecha, cliente, codigo, cantidad: 1, precio: precio ?? prod[codigo].precio, descuento: 0, delivery: 0,
    metodo: fiado ? null : metodo, tasa: bs ? tasa : null, canal: "Instagram", entrega: "En persona", estado,
    cobradoEl: fiado ? null : cobradoEl, costoUnit: +(prod[codigo].costo + empaque).toFixed(5), notas: "",
  };
};
const F = { estado: "Fiado" };
const ventas = [
  V("2026-10-27", "Ana", "NAV-COL-001", { tasa: 900 }),
  V("2026-10-29", "Pedro", "NAV-ANI-001", { metodo: "Efectivo ($)" }),
  V("2026-11-04", "Sofía", "NAV-ARE-001", { tasa: 905 }),
  V("2026-11-06", "Luis", "NAV-PUL-001", { metodo: "Binance (USDT)" }),
  V("2026-11-11", "Ana", "NAV-ANI-002", { tasa: 910 }),
  V("2026-11-13", "María", "NAV-COL-002", { tasa: 910 }),
  V("2026-11-18", "Pedro", "NAV-ARE-002", { tasa: 916 }),
  V("2026-11-20", "Sofía", "NAV-ANI-003", { tasa: 916 }),
  // Carla debe $32 en 7 piezas y ya abonó $16.
  V("2026-11-24", "Carla", "NAV-COL-003", F),
  V("2026-11-24", "Carla", "NAV-ANI-004", F),
  V("2026-11-24", "Carla", "NAV-ANI-005", F),
  V("2026-11-25", "Carla", "NAV-ARE-001", F),
  V("2026-11-25", "Carla", "NAV-ARE-002", { ...F, precio: 3.5 }),
  V("2026-11-26", "Carla", "NAV-ANI-001", F),
  V("2026-11-26", "Carla", "NAV-ANI-002", { ...F, precio: 7.5 }),
  V("2026-12-01", "Luis", "NAV-JUE-001", { tasa: 918 }),
  // Laura debe $22.50.
  V("2026-12-02", "Laura", "NAV-COL-004", F),
  V("2026-12-02", "Laura", "NAV-ANI-003", { ...F, precio: 8.5 }),
  V("2026-12-03", "Laura", "NAV-COL-002", { ...F, precio: 8 }),
  // Única venta cobrada la semana del 7 de diciembre: $2.50.
  V("2026-12-08", "María", "NAV-ARE-001", { tasa: 920 }),
];

const abonos = [{ id: "a-0001", fecha: "2026-11-28", cliente: "Carla", monto: 16, metodo: "Pago móvil (Bs)", tasa: 917, notas: "", saldado: false }];
const gastos = [
  { id: "g-0001", fecha: "2026-10-27", concepto: "Bolsitas", tipo: "Bolsas", pagadoEn: "$", monto: 5, tasa: null, notas: "" },
  { id: "g-0002", fecha: "2026-11-16", concepto: "Envío del pedido", tipo: "Delivery / envíos", pagadoEn: "Bs", monto: 4600, tasa: 915, notas: "" },
  { id: "g-0003", fecha: "2026-12-01", concepto: "Publicidad", tipo: "Publicidad", pagadoEn: "$", monto: 3, tasa: null, notas: "" },
];
const clientes = [...new Set(ventas.map((v) => v.cliente))].sort().map((nombre) => ({ nombre, telefono: null }));
const proveedores = [{ nombre: PROV, whatsapp: null, instagram: null, diasEntrega: "Lunes", pedidoMin: 10, ciudad: "Caracas" }];

const datos = { productos, ventas, compras, pedidos, gastos, abonos, cierres: [], clientes, proveedores, ajustes };
mkdirSync(join(root, "apps/web/src/data"), { recursive: true });
writeFileSync(join(root, "apps/web/src/data/demo.json"), JSON.stringify(datos, null, 1) + "\n");
console.log(`demo.json: ${productos.length} productos, ${ventas.length} ventas`);
