// Textos de WhatsApp que se pueden editar en Ajustes. Cada uno tiene campos entre llaves
// ({cliente}, {total}…) que la app llena sola. Una línea cuyos campos quedan todos vacíos se quita.
import type { Ajustes } from "./types";

export type ClaveTexto =
  | "pedidoTienda"
  | "resumenCompra"
  | "resumenCambio"
  | "estadoCuenta"
  | "recordatorioCobro"
  | "saludoCliente"
  | "pedidoWeb"
  | "pedidoProveedor";

export interface Campo {
  clave: string;
  /** Qué pone la app ahí. */
  que: string;
  /** Valor de ejemplo para la vista previa. */
  ejemplo: string;
}

export interface DefTexto {
  clave: ClaveTexto;
  titulo: string;
  /** Cuándo se usa, en palabras sencillas. */
  cuando: string;
  /** Quién lo manda: Navi a un cliente, un cliente a Navi, o Navi a un proveedor. */
  de: "navi" | "cliente" | "proveedor";
  campos: Campo[];
  original: string;
}

const PIEZAS_CAJA = "• Collar Luna: $6.00\n• 2 × Anillo Trenzado: $8.00";

export const TEXTOS_WA: readonly DefTexto[] = [
  {
    clave: "pedidoTienda",
    titulo: "Pedido desde la tienda web",
    cuando: "Lo manda el cliente a Navi al terminar su compra en la tienda web.",
    de: "cliente",
    campos: [
      { clave: "numero", que: "Número del pedido", ejemplo: "NV-0012" },
      { clave: "piezas", que: "Lista de piezas con su precio en Bs", ejemplo: "• 1 × Luna — 5.635,92 Bs\n• 2 × Trenzado — 7.514,56 Bs" },
      { clave: "total", que: "Total en Bs y en dólares con la tasa", ejemplo: "13.150,48 Bs ($14.00 a tasa BCV 939,32)" },
      { clave: "entrega", que: "Dónde se entrega o si es envío", ejemplo: "en Margarita, Pampatar (el costo lo cuadramos por aquí)" },
      { clave: "nombre", que: "Nombre del cliente", ejemplo: "Ana Pérez" },
      { clave: "whatsapp", que: "WhatsApp del cliente", ejemplo: "0414-555 1234" },
      { clave: "direccion", que: "Dirección o agencia (si la escribió)", ejemplo: "C.C. Sambil, entrada principal" },
      { clave: "pago", que: "Cómo va a pagar", ejemplo: "Pago Móvil" },
      { clave: "nota", que: "Nota del cliente (si dejó una)", ejemplo: "Es para regalo" },
    ],
    original: [
      "¡Hola Navi! Quiero hacer este pedido:",
      "",
      "Pedido {numero}",
      "{piezas}",
      "",
      "Total: {total}",
      "Entrega: {entrega}",
      "",
      "Nombre: {nombre}",
      "WhatsApp: {whatsapp}",
      "Dirección: {direccion}",
      "Pago: {pago}",
      "Nota: {nota}",
    ].join("\n"),
  },
  {
    clave: "resumenCompra",
    titulo: "Resumen de una venta",
    cuando: "Se ofrece al guardar una venta y en el historial, para mandárselo al cliente.",
    de: "navi",
    campos: [
      { clave: "cliente", que: "Nombre del cliente", ejemplo: "Ana" },
      { clave: "fecha", que: "Fecha de la venta", ejemplo: "12 dic." },
      { clave: "piezas", que: "Lista de piezas con su precio", ejemplo: PIEZAS_CAJA },
      { clave: "total", que: "Total en $ (y en Bs si pagó en Bs)", ejemplo: "$14.00 (13.150,48 Bs)" },
      { clave: "pago", que: "Cómo pagó, o lo que quedó fiado", ejemplo: "Pagado con Pago móvil (Bs)." },
    ],
    original: ["¡Hola {cliente}! Gracias por tu compra en Navi ✨", "{fecha}", "", "{piezas}", "", "Total: {total}", "{pago}", "", "¡Gracias por elegirnos! 💛"].join("\n"),
  },
  {
    clave: "resumenCambio",
    titulo: "Resumen de un cambio o devolución",
    cuando: "Se ofrece después de registrar una devolución o un cambio.",
    de: "navi",
    campos: [
      { clave: "cliente", que: "Nombre del cliente", ejemplo: "Ana" },
      { clave: "fecha", que: "Fecha del cambio", ejemplo: "12 dic." },
      { clave: "piezas", que: "Lo que devolvió y lo que se llevó", ejemplo: "↩︎ Devolviste Collar Luna: -$6.00\n• Collar Perla: $6.00" },
      { clave: "diferencia", que: "Cuánto paga, cuánto se le devuelve o si quedó parejo", ejemplo: "El cambio quedó parejo, no hay diferencia que pagar." },
      { clave: "pago", que: "Cómo pagó la diferencia, o lo que quedó fiado", ejemplo: "" },
    ],
    original: ["¡Hola {cliente}! Te dejo el resumen de tu cambio en Navi ✨", "{fecha}", "", "{piezas}", "", "{diferencia}", "{pago}", "", "¡Gracias por elegirnos! 💛"].join("\n"),
  },
  {
    clave: "estadoCuenta",
    titulo: "Estado de cuenta de un fiado",
    cuando: "El botón «Escribirle» en la ficha de un cliente que debe.",
    de: "navi",
    campos: [
      { clave: "cliente", que: "Nombre del cliente", ejemplo: "Ana" },
      { clave: "piezas", que: "Lo que se llevó fiado, con fecha", ejemplo: "2 dic. • Collar Luna: $6.00\n5 dic. • Anillo Ola: $4.00" },
      { clave: "abonado", que: "Lo que ya abonó (si abonó)", ejemplo: "$3.00" },
      { clave: "falta", que: "Lo que falta, en $ y en Bs", ejemplo: "$7.00 (6.575,24 Bs a la tasa BCV de hoy)" },
    ],
    original: ["Hola {cliente}, ¿cómo estás? Te escribo de Navi con tu cuenta:", "", "{piezas}", "", "Abonado: {abonado}", "", "Te faltan {falta}.", "Cuando puedas me avisas. ¡Gracias!"].join("\n"),
  },
  {
    clave: "recordatorioCobro",
    titulo: "Recordatorio de cobro",
    cuando: "El botón de WhatsApp en «Te deben», en la pantalla Hoy.",
    de: "navi",
    campos: [
      { clave: "cliente", que: "Nombre del cliente", ejemplo: "Ana" },
      { clave: "falta", que: "Lo que falta, en $ y en Bs", ejemplo: "$7.00 (6.575,24 Bs a la tasa BCV de hoy)" },
    ],
    original: "Hola {cliente}, ¿cómo estás? Te escribo de Navi por las piezas que te llevaste. Quedan {falta}. Cuando puedas me avisas. ¡Gracias!",
  },
  {
    clave: "saludoCliente",
    titulo: "Saludo a un cliente",
    cuando: "«Escribirle» en la ficha de un cliente que no debe nada.",
    de: "navi",
    campos: [{ clave: "cliente", que: "Nombre del cliente", ejemplo: "Ana" }],
    original: "Hola {cliente}, ¿cómo estás? Te escribo de Navi.",
  },
  {
    clave: "pedidoWeb",
    titulo: "Respuesta a un pedido web",
    cuando: "«Escribirle» en Pedidos web, para contestarle a quien compró en la tienda.",
    de: "navi",
    campos: [
      { clave: "nombre", que: "Primer nombre del cliente", ejemplo: "Ana" },
      { clave: "numero", que: "Número del pedido", ejemplo: "NV-0012" },
      { clave: "total", que: "Total del pedido en $ y en Bs", ejemplo: "$14.00 (13.150,48 Bs)" },
    ],
    original: "¡Hola {nombre}! Te escribimos de Navi por tu pedido {numero}.",
  },
  {
    clave: "pedidoProveedor",
    titulo: "Pedido a un proveedor",
    cuando: "«Enviar lista por WhatsApp» al armar un pedido de compra.",
    de: "proveedor",
    campos: [{ clave: "piezas", que: "Lista de piezas con color y material", ejemplo: "- 6 x Collar Luna (Dorado, Oro chino)\n- 4 x Anillo Ola (Plateado, Acero)" }],
    original: ["Hola, buenas. Quiero hacer un pedido para Navi:", "{piezas}", "", "¿Me confirman disponibilidad y el total? Gracias."].join("\n"),
  },
];

export const defTexto = (clave: ClaveTexto) => TEXTOS_WA.find((t) => t.clave === clave)!;

/** El texto que se usa: el que escribió Navi, o el original si no lo cambió. */
export function plantillaDe(ajustes: Pick<Ajustes, "textosWa"> | null | undefined, clave: ClaveTexto): string {
  const propio = ajustes?.textosWa?.[clave];
  return propio && propio.trim() ? propio : defTexto(clave).original;
}

/** Llena los campos. Una línea cuyos campos conocidos quedan todos vacíos se quita; los campos que no existen se dejan como están. */
export function rellenar(plantilla: string, valores: Record<string, string | null | undefined>): string {
  const lineas = plantilla
    .replace(/\r/g, "")
    .split("\n")
    .flatMap((l) => {
      const usados = [...l.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((k) => k in valores);
      if (usados.length && usados.every((k) => !(valores[k] ?? "").trim())) return [];
      return [l.replace(/\{(\w+)\}/g, (m, k: string) => (k in valores ? (valores[k] ?? "") : m))];
    });
  return lineas.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Vista previa con los valores de ejemplo. */
export const ejemploTexto = (clave: ClaveTexto, plantilla: string) =>
  rellenar(plantilla, Object.fromEntries(defTexto(clave).campos.map((c) => [c.clave, c.ejemplo])));

/** Campos que la plantilla usa pero que ese mensaje no tiene (probablemente un error al escribir). */
export const camposDesconocidos = (clave: ClaveTexto, plantilla: string) => {
  const validos = new Set(defTexto(clave).campos.map((c) => c.clave));
  return [...new Set([...plantilla.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].filter((k) => !validos.has(k));
};
