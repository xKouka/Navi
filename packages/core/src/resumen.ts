// Textos para mandar por WhatsApp: resumen de una compra y estado de cuenta.
import { totalVenta } from "./calculos";
import { fmtBs, fmtCorta, fmtUsd, nombreProducto } from "./formato";
import { plantillaDe, rellenar } from "./textosWa";
import type { Ajustes, Producto, Venta } from "./types";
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
 * Usa el texto de Ajustes > Textos de WhatsApp si lo cambiaron.
 */
export function resumenCompra(
  filas: readonly Venta[],
  productos: readonly Producto[],
  o: { tasa: number; falta?: number; ajustes?: Pick<Ajustes, "textosWa"> | null },
): string {
  if (!filas.length) return "";
  const v = filas[0];
  const total = r2(sum(filas, totalVenta));
  const hayDevolucion = filas.some((x) => x.cantidad < 0);
  const fiado = filas.every((x) => x.estado === "Fiado");
  const metodo = filas.find((x) => x.metodo)?.metodo ?? null;
  const tasa = filas.find((x) => x.tasa)?.tasa ?? o.tasa;
  const enBs = monedaDe(metodo) === "Bs" && tasa ? ` (${fmtBs(Math.abs(total) * tasa)})` : "";
  const pago = fiado
    ? o.falta && o.falta > 0
      ? `Quedó fiado. En total te faltan ${fmtUsd(o.falta)}.`
      : "Quedó fiado."
    : metodo && total > 0
      ? `Pagado con ${metodo}.`
      : "";
  const valores = { cliente: v.cliente.trim(), fecha: fmtCorta(v.fecha), piezas: filas.map((x) => linea(x, productos)).join("\n"), pago };
  if (!hayDevolucion) return rellenar(plantillaDe(o.ajustes, "resumenCompra"), { ...valores, total: `${fmtUsd(total)}${enBs}` });
  const diferencia =
    total < 0
      ? `Te devolvemos ${fmtUsd(-total)}${enBs}${metodo ? ` por ${metodo}` : ""}.`
      : total === 0
        ? "El cambio quedó parejo, no hay diferencia que pagar."
        : `Total: ${fmtUsd(total)}${enBs}`;
  return rellenar(plantillaDe(o.ajustes, "resumenCambio"), { ...valores, diferencia });
}

/** Lo que falta, en $ y en Bs a la tasa de hoy. */
export const textoFalta = (falta: number, tasa: number) => `${fmtUsd(falta)}${tasa ? ` (${fmtBs(falta * tasa)} a la tasa BCV de hoy)` : ""}`;

/** Estado de cuenta de un fiado, con lo que se llevó y lo que abonó. */
export function resumenCuenta(
  d: { cliente: string; ventas: readonly Venta[]; abonado: number; falta: number },
  productos: readonly Producto[],
  tasa: number,
  ajustes?: Pick<Ajustes, "textosWa"> | null,
): string {
  return rellenar(plantillaDe(ajustes, "estadoCuenta"), {
    cliente: d.cliente,
    piezas: [...d.ventas].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((v) => `${fmtCorta(v.fecha)} ${linea(v, productos)}`).join("\n"),
    abonado: d.abonado > 0 ? fmtUsd(d.abonado) : "",
    falta: textoFalta(d.falta, tasa),
  });
}
