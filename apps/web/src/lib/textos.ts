import { plantillaDe, rellenar, textoFalta, type Ajustes, type DeudaClienta } from "@navi/core";

export const saludo = () => {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
};

export const mensajeCobro = (d: DeudaClienta, tasa: number, ajustes?: Ajustes | null) =>
  rellenar(plantillaDe(ajustes, "recordatorioCobro"), { cliente: d.cliente, falta: textoFalta(d.falta, tasa) });

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
