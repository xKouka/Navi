export const CATEGORIAS: [string, string][] = [
  ["JUEGO", "Juegos"],
  ["COLLAR", "Collares"],
  ["ARETES", "Aretes"],
  ["EAR CUFF", "Ear cuffs"],
  ["EAR WRAP", "Ear wraps"],
  ["ANILLOS", "Anillos"],
  ["ARGOLLAS", "Argollas"],
  ["PULSERAS", "Pulseras"],
  ["BRAZALETES", "Brazaletes"],
];
export const nombreCategoria = (c: string) => CATEGORIAS.find(([k]) => k === c)?.[1] ?? c;

const PREFIJO: Record<string, string> = {
  JUEGO: "JUE", COLLAR: "COL", ARETES: "ARE", "EAR CUFF": "EAR", "EAR WRAP": "WRA",
  ANILLOS: "ANI", ARGOLLAS: "ARG", PULSERAS: "PUL", BRAZALETES: "PUL",
};
/** Siguiente código libre para la categoría, por ejemplo NAV-COL-007. */
export function siguienteCodigo(categoria: string, existentes: string[]) {
  const pre = `NAV-${PREFIJO[categoria] ?? "OTR"}-`;
  const max = Math.max(0, ...existentes.filter((c) => c.startsWith(pre)).map((c) => Number(c.slice(pre.length)) || 0));
  return pre + String(max + 1).padStart(3, "0");
}
