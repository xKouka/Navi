// Los tipos del negocio. Las fechas van como texto ISO "AAAA-MM-DD" y el dinero, en dólares, salvo cuando el nombre dice Bs.

export const METODOS = [
  "Pago móvil (Bs)",
  "Transferencia (Bs)",
  "Efectivo (Bs)",
  "Efectivo ($)",
  "Binance (USDT)",
  "Zelle ($)",
] as const;
export type Metodo = (typeof METODOS)[number];
/** Formas de pago que Navi acepta hoy. Las demás se quedan en el tipo solo por si aparecen en datos viejos. */
export const METODOS_EN_USO: readonly Metodo[] = ["Pago móvil (Bs)", "Transferencia (Bs)", "Efectivo ($)", "Binance (USDT)"];
/** Pagos que dejan una captura del banco. */
export const pideCaptura = (m: Metodo | null | undefined) => m === "Pago móvil (Bs)" || m === "Transferencia (Bs)";
export type Moneda = "Bs" | "$" | "USDT";

export const CANALES = ["En persona", "WhatsApp", "Instagram", "TikTok", "Tienda web", "Feria / bazar", "Otro"] as const;
export const ENTREGAS = ["En persona", "Delivery", "Punto de encuentro", "MRW", "Zoom"] as const;
export const TIPOS_GASTO = ["Bolsas", "Impresiones", "Delivery / envíos", "Publicidad", "Otro"] as const;
/** Estos gastos ya se descuentan pieza a pieza como empaque, así que no cuentan otra vez en el cierre. */
export const GASTOS_FUERA_DEL_CIERRE: readonly string[] = ["Bolsas", "Impresiones"];

export type EstadoVenta = "Pagado" | "Fiado";
export type EstadoStock = "OK" | "Reponer" | "Agotado";

export interface Producto {
  codigo: string;
  categoria: string;
  descripcion: string;
  color: string;
  material: string;
  proveedor: string;
  costo: number;
  precio: number;
  stockInicial: number;
  /** Si es null se usa el de Ajustes. */
  stockMinimo: number | null;
  foto: string | null;
  activo: boolean;
}

export interface Venta {
  id: string;
  fecha: string;
  cliente: string;
  codigo: string;
  cantidad: number;
  precio: number;
  descuento: number;
  delivery: number;
  metodo: Metodo | null;
  /** Tasa BCV del cobro, solo cuando se cobra en Bs. */
  tasa: number | null;
  canal: string;
  entrega: string;
  estado: EstadoVenta;
  /** Día en que pagó, si fue distinto al de la venta. */
  cobradoEl: string | null;
  /** Costo de una pieza al momento de vender, con el empaque incluido. */
  costoUnit: number;
  notas: string;
  /** Si esta fila es una devolución (cantidad negativa), la venta que devuelve. */
  devolucionDe?: string | null;
  /** Captura del pago (Pago móvil o transferencia): ruta en Storage o imagen en el navegador. */
  comprobante?: string | null;
}

export interface Compra {
  id: string;
  fecha: string;
  proveedor: string;
  codigo: string;
  cantidad: number;
  costo: number;
  /** Tasa BCV si se pagó en Bs. */
  tasa: number | null;
  notas: string;
  /** Pedido al que pertenece esta línea. Null en compras sueltas viejas (cuentan como recibidas). */
  pedido?: string | null;
}

/** Un pedido grande al proveedor: junta muchas líneas de Compra. */
export interface Pedido {
  id: string;
  /** Día en que se hizo y pagó el pedido. */
  fecha: string;
  proveedor: string;
  pagadoEn: Moneda;
  /** Tasa BCV del pago, solo si se pagó en Bs. */
  tasa: number | null;
  /** Gasto de envío anotado junto con el pedido, si hubo. */
  gastoEnvio: string | null;
  /** Día en que llegó. Null mientras viene en camino: sus piezas aún no suman al stock. */
  recibidoEl: string | null;
  notas: string;
}

export interface Gasto {
  id: string;
  fecha: string;
  concepto: string;
  tipo: string;
  pagadoEn: Moneda;
  /** En la moneda de pagadoEn. */
  monto: number;
  tasa: number | null;
  notas: string;
}

export interface Abono {
  id: string;
  fecha: string | null;
  cliente: string;
  monto: number;
  metodo: Metodo | null;
  notas: string;
  /** Se marca cuando la deuda quedó saldada, para que no se descuente de fiados futuros. */
  saldado: boolean;
  /** Tasa del abono, solo si se pagó en Bs. El dinero de los abonos entra al cierre de la semana en que llegó. */
  tasa?: number | null;
  /** Captura del pago, igual que en las ventas. */
  comprobante?: string | null;
}

export interface Cierre {
  /** Lunes de la semana. */
  semana: string;
  bsAUsdt: number | null;
  tasaCambio: number | null;
  usdtRecibidos: number | null;
  bsEnBanco: number | null;
  notas: string;
  cerradoEl: string | null;
}

export interface Cliente {
  nombre: string;
  telefono: string | null;
  instagram?: string | null;
  /** Zona o sector donde vive, para las entregas. */
  zona?: string | null;
  /** Cumpleaños como MM-DD. */
  cumple?: string | null;
  notas?: string;
}

export interface Proveedor {
  nombre: string;
  whatsapp: string | null;
  instagram: string | null;
  diasEntrega: string;
  pedidoMin: number;
  ciudad: string;
}

export interface Ajustes {
  tasaHoy: number;
  /** Fecha valor de la tasa (AAAA-MM-DD) y de dónde salió: la API del BCV o escrita a mano. */
  tasaFecha?: string | null;
  tasaFuente?: "bcv" | "manual";
  crec: number;
  sueldo: number;
  colchon: number;
  personas: number;
  stockMin: number;
  bolsa: number;
  impresion: number;
  /** Textos de WhatsApp cambiados en Ajustes (los que faltan usan el original). */
  textosWa?: Partial<Record<import("./textosWa").ClaveTexto, string>>;
}

export interface Datos {
  productos: Producto[];
  ventas: Venta[];
  compras: Compra[];
  pedidos: Pedido[];
  gastos: Gasto[];
  abonos: Abono[];
  cierres: Cierre[];
  clientes: Cliente[];
  proveedores: Proveedor[];
  ajustes: Ajustes;
}

export const AJUSTES_INICIALES: Ajustes = {
  tasaHoy: 0,
  crec: 0.5,
  sueldo: 0.3,
  colchon: 0.2,
  personas: 2,
  stockMin: 1,
  bolsa: 0.05,
  impresion: 0.23478,
};
