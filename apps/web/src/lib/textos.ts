import { fmtBs, fmtUsd, type DeudaClienta } from "@navi/core";

export const saludo = () => {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
};

export const mensajeCobro = (d: DeudaClienta, tasa: number) =>
  `Hola ${d.cliente}, ¿cómo estás? Te escribo de Navi por las piezas que te llevaste. ` +
  `Quedan ${fmtUsd(d.falta)}${tasa ? ` (${fmtBs(d.falta * tasa)} a la tasa BCV de hoy)` : ""}. ` +
  `Cuando puedas me avisas. ¡Gracias!`;

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
