// Dónde se guardan los datos. Sin Supabase configurado, todo queda en este navegador (modo local, con los datos de la hoja).
// Con NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY, se guarda en Supabase y lo ven los dos.
import { AJUSTES_INICIALES, migrarPedidos, type Abono, type Ajustes, type Cierre, type Cliente, type Compra, type Datos, type Gasto, type Pedido, type Producto, type Proveedor, type Venta } from "@navi/core";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type Tabla = "ventas" | "compras" | "pedidos" | "gastos" | "abonos" | "cierres" | "productos" | "clientes";
export type TablaBorrable = "ventas" | "compras" | "pedidos" | "gastos" | "abonos";
export type Cambio =
  | { tipo: "ventas"; filas: Venta[] }
  | { tipo: "compras"; filas: Compra[] }
  | { tipo: "pedidos"; filas: Pedido[] }
  | { tipo: "gastos"; filas: Gasto[] }
  | { tipo: "abonos"; filas: Abono[] }
  | { tipo: "cierres"; filas: Cierre[] }
  | { tipo: "productos"; filas: Producto[] }
  | { tipo: "clientes"; filas: Cliente[] }
  | { tipo: "ajustes"; valor: Ajustes }
  | { tipo: "borrar"; tabla: TablaBorrable; ids: string[] };

export interface Repo {
  modo: "local" | "supabase";
  cargar(): Promise<Datos>;
  /** Guarda la tasa oficial del BCV. Cualquier usuario puede hacerlo, aunque no pueda cambiar los demás ajustes. */
  guardarTasaBcv(tasa: number, fecha: string): Promise<void>;
  guardar(cambios: Cambio[]): Promise<void>;
  /** Guarda la captura de un pago y devuelve cómo encontrarla después. */
  subirComprobante(img: Blob): Promise<string>;
  /** Dirección para mostrar una captura guardada. */
  verComprobante(ref: string): Promise<string>;
}

const BUCKET = "comprobantes";
const aDataUrl = (b: Blob) =>
  new Promise<string>((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => mal(r.error);
    r.readAsDataURL(b);
  });

/** Clave de cada fila, para reemplazar en vez de duplicar. */
export const claveDe: Record<Tabla, (x: never) => string> = {
  ventas: (x: Venta) => x.id,
  compras: (x: Compra) => x.id,
  pedidos: (x: Pedido) => x.id,
  gastos: (x: Gasto) => x.id,
  abonos: (x: Abono) => x.id,
  cierres: (x: Cierre) => x.semana,
  productos: (x: Producto) => x.codigo,
  clientes: (x: Cliente) => x.nombre,
} as Record<Tabla, (x: never) => string>;

export function aplicar(d: Datos, cambios: Cambio[]): Datos {
  let out = d;
  for (const c of cambios) {
    if (c.tipo === "ajustes") {
      out = { ...out, ajustes: c.valor };
    } else if (c.tipo === "borrar") {
      const ids = new Set(c.ids);
      out = { ...out, [c.tabla]: (out[c.tabla] as { id: string }[]).filter((x) => !ids.has(x.id)) };
    } else {
      const key = claveDe[c.tipo] as (x: unknown) => string;
      const nuevas = new Map(c.filas.map((f) => [key(f), f]));
      const actuales = out[c.tipo] as unknown[];
      const quedan = actuales.map((x) => nuevas.get(key(x)) ?? x);
      const vistas = new Set(actuales.map(key));
      out = { ...out, [c.tipo]: [...quedan, ...c.filas.filter((f) => !vistas.has(key(f)))] };
    }
  }
  return out;
}

/* ---------- modo local ---------- */

const KEY = "navi-caja:v1";

const VACIO: Omit<Datos, "ajustes"> = { productos: [], ventas: [], compras: [], pedidos: [], gastos: [], abonos: [], cierres: [], clientes: [], proveedores: [] };

export function repoLocal(): Repo {
  return {
    modo: "local",
    subirComprobante: aDataUrl,
    async verComprobante(ref) {
      return ref;
    },
    async cargar() {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
      if (raw) {
        try {
          return migrarPedidos(JSON.parse(raw) as Datos);
        } catch {
          /* datos dañados: se vuelve a la copia de la hoja */
        }
      }
      // La copia de la hoja solo se carga en modo local: así no viaja dentro de la app publicada.
      // Sin la variable de la copia de prueba, este bloque desaparece al compilar y los datos no se publican.
      if (process.env.NEXT_PUBLIC_NAVI_LOCAL === "1") {
        const seed = (await import("@/data/demo.json")).default;
        return migrarPedidos(structuredClone(seed) as unknown as Datos);
      }
      return migrarPedidos({ ...VACIO, ajustes: AJUSTES_INICIALES });
    },
    async guardarTasaBcv(tasa, fecha) {
      const actual = await this.cargar();
      await this.guardar([{ tipo: "ajustes", valor: { ...actual.ajustes, tasaHoy: tasa, tasaFecha: fecha, tasaFuente: "bcv" } }]);
    },
    async guardar(cambios) {
      const actual = await this.cargar();
      localStorage.setItem(KEY, JSON.stringify(aplicar(actual, cambios)));
    },
  };
}

export const borrarLocal = () => localStorage.removeItem(KEY);

/* ---------- Supabase ---------- */

const n = (v: unknown) => (v == null ? null : Number(v));

const desde = {
  producto: (r: Record<string, unknown>): Producto => ({
    codigo: r.codigo as string, categoria: r.categoria as string, descripcion: r.descripcion as string,
    color: r.color as string, material: r.material as string, proveedor: (r.proveedor as string) || "",
    costo: Number(r.costo), precio: Number(r.precio), stockInicial: Number(r.stock_inicial),
    stockMinimo: n(r.stock_minimo), foto: (r.foto as string) || null, activo: !!r.activo,
  }),
  venta: (r: Record<string, unknown>): Venta => ({
    id: r.id as string, fecha: r.fecha as string, cliente: r.cliente as string, codigo: r.codigo as string,
    cantidad: Number(r.cantidad), precio: Number(r.precio), descuento: Number(r.descuento), delivery: Number(r.delivery),
    metodo: (r.metodo as Venta["metodo"]) || null, tasa: n(r.tasa), canal: r.canal as string, entrega: r.entrega as string,
    estado: r.estado as Venta["estado"], cobradoEl: (r.cobrado_el as string) || null, costoUnit: Number(r.costo_unit),
    notas: (r.notas as string) || "", devolucionDe: (r.devolucion_de as string) || null,
    comprobante: (r.comprobante as string) || null,
  }),
  compra: (r: Record<string, unknown>): Compra => ({
    id: r.id as string, fecha: r.fecha as string, proveedor: r.proveedor as string, codigo: r.codigo as string,
    cantidad: Number(r.cantidad), costo: Number(r.costo), tasa: n(r.tasa), notas: (r.notas as string) || "",
    pedido: (r.pedido as string) || null,
  }),
  pedido: (r: Record<string, unknown>): Pedido => ({
    id: r.id as string, fecha: r.fecha as string, proveedor: (r.proveedor as string) || "", pagadoEn: (r.pagado_en as Pedido["pagadoEn"]) || "Bs",
    tasa: n(r.tasa), gastoEnvio: (r.gasto_envio as string) || null, recibidoEl: (r.recibido_el as string) || null, notas: (r.notas as string) || "",
  }),
  gasto: (r: Record<string, unknown>): Gasto => ({
    id: r.id as string, fecha: r.fecha as string, concepto: r.concepto as string, tipo: r.tipo as string,
    pagadoEn: r.pagado_en as Gasto["pagadoEn"], monto: Number(r.monto), tasa: n(r.tasa), notas: (r.notas as string) || "",
  }),
  abono: (r: Record<string, unknown>): Abono => ({
    id: r.id as string, fecha: (r.fecha as string) || null, cliente: r.cliente as string, monto: Number(r.monto),
    metodo: (r.metodo as Abono["metodo"]) || null, notas: (r.notas as string) || "", saldado: !!r.saldado,
    tasa: n(r.tasa),
    comprobante: (r.comprobante as string) || null,
  }),
  cierre: (r: Record<string, unknown>): Cierre => ({
    semana: r.semana as string, bsAUsdt: n(r.bs_a_usdt), tasaCambio: n(r.tasa_cambio), usdtRecibidos: n(r.usdt_recibidos),
    bsEnBanco: n(r.bs_en_banco), notas: (r.notas as string) || "", cerradoEl: (r.cerrado_el as string) || null,
  }),
  proveedor: (r: Record<string, unknown>): Proveedor => ({
    nombre: r.nombre as string, whatsapp: (r.whatsapp as string) || null, instagram: (r.instagram as string) || null,
    diasEntrega: (r.dias_entrega as string) || "", pedidoMin: Number(r.pedido_min), ciudad: (r.ciudad as string) || "",
  }),
  ajustes: (r: Record<string, unknown>): Ajustes => ({
    tasaHoy: Number(r.tasa_hoy), tasaFecha: (r.tasa_fecha as string) || null, tasaFuente: r.tasa_fuente === "manual" ? "manual" : "bcv", crec: Number(r.crec), sueldo: Number(r.sueldo), colchon: Number(r.colchon),
    personas: Number(r.personas), stockMin: Number(r.stock_min), bolsa: Number(r.bolsa), impresion: Number(r.impresion),
  }),
};

const hacia = {
  productos: (p: Producto) => ({
    codigo: p.codigo, categoria: p.categoria, descripcion: p.descripcion, color: p.color, material: p.material,
    proveedor: p.proveedor || null, costo: p.costo, precio: p.precio, stock_inicial: p.stockInicial,
    stock_minimo: p.stockMinimo, foto: p.foto, activo: p.activo,
  }),
  ventas: (v: Venta) => ({
    id: v.id, fecha: v.fecha, cliente: v.cliente, codigo: v.codigo, cantidad: v.cantidad, precio: v.precio,
    descuento: v.descuento, delivery: v.delivery, metodo: v.metodo, tasa: v.tasa, canal: v.canal, entrega: v.entrega,
    estado: v.estado, cobrado_el: v.cobradoEl, costo_unit: v.costoUnit, notas: v.notas,
    devolucion_de: v.devolucionDe ?? null, comprobante: v.comprobante ?? null,
  }),
  compras: (c: Compra) => ({
    id: c.id, fecha: c.fecha, proveedor: c.proveedor, codigo: c.codigo, cantidad: c.cantidad, costo: c.costo, tasa: c.tasa, notas: c.notas,
    pedido: c.pedido ?? null,
  }),
  pedidos: (p: Pedido) => ({
    id: p.id, fecha: p.fecha, proveedor: p.proveedor, pagado_en: p.pagadoEn, tasa: p.tasa, gasto_envio: p.gastoEnvio,
    recibido_el: p.recibidoEl, notas: p.notas,
  }),
  gastos: (g: Gasto) => ({
    id: g.id, fecha: g.fecha, concepto: g.concepto, tipo: g.tipo, pagado_en: g.pagadoEn, monto: g.monto, tasa: g.tasa, notas: g.notas,
  }),
  abonos: (a: Abono) => ({
    id: a.id, fecha: a.fecha, cliente: a.cliente, monto: a.monto, metodo: a.metodo, notas: a.notas, saldado: a.saldado,
    tasa: a.tasa ?? null, comprobante: a.comprobante ?? null,
  }),
  cierres: (c: Cierre) => ({
    semana: c.semana, bs_a_usdt: c.bsAUsdt, tasa_cambio: c.tasaCambio, usdt_recibidos: c.usdtRecibidos,
    bs_en_banco: c.bsEnBanco, notas: c.notas, cerrado_el: c.cerradoEl,
  }),
  clientes: (c: Cliente) => ({ nombre: c.nombre, telefono: c.telefono, instagram: c.instagram ?? null, zona: c.zona ?? null, cumple: c.cumple ?? null, notas: c.notas ?? "" }),
};

const PK: Record<Tabla, string> = {
  ventas: "id", compras: "id", pedidos: "id", gastos: "id", abonos: "id", cierres: "semana", productos: "codigo", clientes: "nombre",
};

let cliente: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // NEXT_PUBLIC_NAVI_LOCAL=1 arranca la copia de prueba con los datos en el navegador, sin tocar Supabase.
  if (!url || !key || process.env.NEXT_PUBLIC_NAVI_LOCAL === "1") return null;
  cliente ??= createClient(url, key);
  return cliente;
}

export function repoSupabase(sb: SupabaseClient): Repo {
  const todo = async <T>(tabla: string, map: (r: Record<string, unknown>) => T, orden?: string, clave = "id") => {
    // Supabase entrega como mucho 1000 filas por consulta: se piden por páginas hasta traerlas todas.
    const PAGINA = 1000;
    const filas: Record<string, unknown>[] = [];
    for (let i = 0; ; i += PAGINA) {
      let q = sb.from(tabla).select("*");
      if (orden) q = q.order(orden);
      // Un orden único (la clave al final) para que ninguna fila se repita ni se salte entre páginas.
      if (orden !== clave) q = q.order(clave);
      const { data, error } = await q.range(i, i + PAGINA - 1);
      if (error) throw error;
      filas.push(...(data || []));
      if (!data || data.length < PAGINA) break;
    }
    return filas.map(map);
  };
  return {
    modo: "supabase",
    async subirComprobante(img) {
      const ruta = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(ruta, img, { contentType: img.type || "image/jpeg", upsert: false });
      if (error) throw error;
      return ruta;
    },
    async verComprobante(ref) {
      if (ref.startsWith("data:")) return ref;
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(ref, 5 * 60);
      if (error) throw error;
      return data.signedUrl;
    },
    async cargar() {
      const [productos, ventas, compras, pedidos, gastos, abonos, cierres, clientes, proveedores, ajustesRows] = await Promise.all([
        todo("productos", desde.producto, "codigo", "codigo"),
        todo("ventas", desde.venta, "fecha"),
        todo("compras", desde.compra, "fecha"),
        todo("pedidos", desde.pedido, "fecha"),
        todo("gastos", desde.gasto, "fecha"),
        todo("abonos", desde.abono),
        todo("cierres", desde.cierre, "semana", "semana"),
        todo("clientes", (r) => ({
          nombre: r.nombre as string, telefono: (r.telefono as string) || null, instagram: (r.instagram as string) || null,
          zona: (r.zona as string) || null, cumple: (r.cumple as string) || null, notas: (r.notas as string) || "",
        }), "nombre", "nombre"),
        todo("proveedores", desde.proveedor, "nombre", "nombre"),
        todo("ajustes", desde.ajustes),
      ]);
      return migrarPedidos({ productos, ventas, compras, pedidos, gastos, abonos, cierres, clientes, proveedores, ajustes: ajustesRows[0] ?? AJUSTES_INICIALES });
    },
    async guardarTasaBcv(tasa, fecha) {
      const { error } = await sb.rpc("actualizar_tasa_bcv", { p_tasa: tasa, p_fecha: fecha });
      if (error) throw error;
    },
    async guardar(cambios) {
      for (const c of cambios) {
        if (c.tipo === "ajustes") {
          const a = c.valor;
          const { error } = await sb.from("ajustes").update({
            tasa_hoy: a.tasaHoy, tasa_fecha: a.tasaFecha || null, tasa_fuente: a.tasaFuente ?? "bcv", crec: a.crec, sueldo: a.sueldo, colchon: a.colchon, personas: a.personas,
            stock_min: a.stockMin, bolsa: a.bolsa, impresion: a.impresion, actualizado_el: new Date().toISOString(),
          }).eq("id", 1);
          if (error) throw error;
        } else if (c.tipo === "borrar") {
          const { error } = await sb.from(c.tabla).delete().in("id", c.ids);
          if (error) throw error;
        } else if (c.filas.length) {
          const map = hacia[c.tipo] as (x: unknown) => Record<string, unknown>;
          const { error } = await sb.from(c.tipo).upsert(c.filas.map(map), { onConflict: PK[c.tipo] });
          if (error) throw error;
        }
      }
    },
  };
}
