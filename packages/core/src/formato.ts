// Formatos como en la hoja: punto decimal y coma de miles (914.02, 59,788.30 Bs).
import { parseDate } from "./util";

const n2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtNum = (n: number) => n2.format(n || 0);
export const fmtUsd = (n: number) => (n < -0.004 ? "-" : "") + "$" + n2.format(Math.abs(n || 0));
export const fmtBs = (n: number) => (n < -0.004 ? "-" : "") + n2.format(Math.abs(n || 0)) + " Bs";
export const fmtUsdt = (n: number) => n2.format(n || 0) + " USDT";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** "24 nov" */
export const fmtCorta = (s: string) => {
  const d = parseDate(s);
  return `${d.getDate()} ${MESES[d.getMonth()]}`;
};
/** "24/11" */
export const fmtDiaMes = (s: string) => {
  const d = parseDate(s);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};
/** "Miércoles 10 de diciembre" */
export const fmtLarga = (s: string) => {
  const d = parseDate(s);
  const t = `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES_LARGOS[d.getMonth()]}`;
  return t[0].toUpperCase() + t.slice(1);
};
export const nombreMes = (s: string) => MESES_LARGOS[parseDate(s).getMonth()];
/** "Del lunes 23 al domingo 29 de noviembre" */
export const fmtSemana = (lunes: string) => {
  const a = parseDate(lunes);
  const b = parseDate(lunes);
  b.setDate(b.getDate() + 6);
  const mesA = MESES_LARGOS[a.getMonth()];
  const mesB = MESES_LARGOS[b.getMonth()];
  return mesA === mesB
    ? `Del lunes ${a.getDate()} al domingo ${b.getDate()} de ${mesB}`
    : `Del lunes ${a.getDate()} de ${mesA} al domingo ${b.getDate()} de ${mesB}`;
};
/** "23 al 29 nov" */
export const fmtSemanaCorta = (lunes: string) => {
  const a = parseDate(lunes);
  const b = parseDate(lunes);
  b.setDate(b.getDate() + 6);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} al ${b.getDate()} ${MESES[b.getMonth()]}`
    : `${a.getDate()} ${MESES[a.getMonth()]} al ${b.getDate()} ${MESES[b.getMonth()]}`;
};
export const nombreProducto = (p: { categoria: string; descripcion: string }) => {
  const cat = p.categoria.toLowerCase();
  const map: Record<string, string> = {
    juego: "Juego", "ear cuff": "Ear cuff", aretes: "Aretes", "ear wrap": "Ear wrap", collar: "Collar",
    argollas: "Argollas", anillos: "Anillo", pulseras: "Pulsera", brazaletes: "Brazalete",
  };
  return `${map[cat] || p.categoria} ${p.descripcion.trim()}`;
};
