// Textos para mandar por WhatsApp: resumen de una compra y estado de cuenta.
import { totalVenta } from "./calculos";
import { fmtBs, fmtCorta, fmtUsd, nombreProducto } from "./formato";
import type { Producto, Venta } from "./types";
import { monedaDe, r2, sum } from "./util";

const linea = (v: Venta, productos: readonly Producto[]) => {
  const p = productos.find((x) => x.codigo === v.codigo);
  const nombre = p ? nombreProducto(p) : v.codigo;
  const n = Math.abs(v.cantidad);
  return `${v.cantidad < 0 ? "↩︎ Devolviste" : "•"} ${n > 1 ? `${n} × ` : ""}${nombre}: ${fmtUsd(totalVenta(v))}`;
};

/** Las filas de una misma compra: mismo día y mismo cliente. */
export const compraDe = (ventas: readonly Venta[], v: Venta) =>
  ventas.filter((x) => x.fecha === v.fecha && x.cliente.trim().toLowerCase() === v.cliente.trim().toLowerCase());

/**
 * Resumen de una compra (o de un cambio) para mandárselo al cliente.
 * `falta` es lo que debe en total después de esta compra, si tiene fiado.
 */
export function resumenCompra(filas: readonly Venta[], productos: readonly Producto[], o: { tasa: number; falta?: number }): string {
  if (!filas.length) return "";
  const v = filas[0];
  const total = r2(sum(filas, totalVenta));
  const hayDevolucion = filas.some((x) => x.cantidad < 0);
  const fiado = filas.every((x) => x.estado === "Fiado");
  const metodo = filas.find((x) => x.metodo)?.metodo ?? null;
  const tasa = filas.find((x) => x.tasa)?.tasa ?? o.tasa;
  const enBs = monedaDe(metodo) === "Bs" && tasa ? ` (${fmtBs(Math.abs(total) * tasa)})` : "";
  const partes = [
    `¡Hola ${v.cliente.trim()}! ${hayDevolucion ? "Te dejo el resumen de tu cambio" : "Gracias por tu compra"} en Navi ✨`,
    fmtCorta(v.fecha),
    "",
    ...filas.map((x) => linea(x, productos)),
    "",
  ];
  if (hayDevolucion && total < 0) partes.push(`Te devolvemos ${fmtUsd(-total)}${enBs}${metodo ? ` por ${metodo}` : ""}.`);
  else if (hayDevolucion && total === 0) partes.push("El cambio quedó parejo, no hay diferencia que pagar.");
  else partes.push(`Total: ${fmtUsd(total)}${enBs}`);
  if (fiado) partes.push(o.falta && o.falta > 0 ? `Quedó fiado. En total te faltan ${fmtUsd(o.falta)}.` : "Quedó fiado.");
  else if (metodo && total > 0) partes.push(`Pagado con ${metodo}.`);
  partes.push("", "¡Gracias por elegirnos! 💛");
  return partes.join("\n");
}

/** Estado de cuenta de un fiado, con lo que se llevó y lo que abonó. */
export function resumenCuenta(
  d: { cliente: string; ventas: readonly Venta[]; abonado: number; falta: number },
  productos: readonly Producto[],
  tasa: number,
): string {
  return [
    `Hola ${d.cliente}, ¿cómo estás? Te escribo de Navi con tu cuenta:`,
    "",
    ...[...d.ventas].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((v) => `${fmtCorta(v.fecha)} ${linea(v, productos)}`),
    ...(d.abonado > 0 ? ["", `Abonado: ${fmtUsd(d.abonado)}`] : []),
    "",
    `Te faltan ${fmtUsd(d.falta)}${tasa ? ` (${fmtBs(d.falta * tasa)} a la tasa BCV de hoy)` : ""}.`,
    "Cuando puedas me avisas. ¡Gracias!",
  ].join("\n");
}
