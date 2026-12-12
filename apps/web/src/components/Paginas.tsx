"use client";
import { useEffect, useState, type RefObject } from "react";
import { Icon } from "./Icon";

const ALTO_PAGINADOR = 64;

/**
 * Parte una lista de fichas en páginas que caben en la pantalla sin hacer scroll.
 * Mide cuántas columnas tiene la cuadrícula y cuántas filas entran debajo de ella.
 * `reinicio` vuelve a la primera página cuando cambia (búsqueda, filtro).
 */
export function usePaginas<T>(
  items: T[],
  gridRef: RefObject<HTMLElement | null>,
  reinicio: string,
  /** Para tablas: una columna, sin espacio entre filas. `reserva` = px que van debajo de la lista. */
  opciones: { tabla?: boolean; reserva?: number; minFilas?: number } = {},
) {
  const { tabla = false, reserva = ALTO_PAGINADOR, minFilas = 1 } = opciones;
  const [porPagina, setPorPagina] = useState(12);
  const [pagina, setPagina] = useState(0);
  const [clave, setClave] = useState(reinicio);
  if (clave !== reinicio) {
    setClave(reinicio);
    setPagina(0);
  }

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const medir = () => {
      const st = getComputedStyle(grid);
      const cols = tabla ? ["1"] : st.gridTemplateColumns.split(" ").filter(Boolean);
      const ancho = parseFloat(cols[0]) || 160;
      const gap = tabla ? 0 : parseFloat(st.rowGap) || 16;
      const altos = [...grid.children].map((c) => (c as HTMLElement).offsetHeight);
      const ficha = Math.max(0, ...altos) || (tabla ? 52 : ancho + 100);
      const arriba = grid.getBoundingClientRect().top + window.scrollY;
      const filas = Math.max(minFilas, Math.floor((window.innerHeight - arriba - reserva + gap) / (ficha + gap)));
      setPorPagina(Math.max(1, cols.length) * filas);
    };
    // Una tabla (tbody) no siempre avisa sus cambios de tamaño: se observa la tabla entera.
    const ro = new ResizeObserver(medir);
    ro.observe(tabla ? (grid.closest("table") ?? grid) : grid);
    window.addEventListener("resize", medir);
    const raf = requestAnimationFrame(medir);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", medir);
    };
  }, [gridRef, tabla, reserva, minFilas]);

  const total = Math.max(1, Math.ceil(items.length / porPagina));
  const actual = Math.min(pagina, total - 1);
  return {
    visibles: items.slice(actual * porPagina, (actual + 1) * porPagina),
    pagina: actual,
    total,
    porPagina,
    irA: (p: number) => setPagina(Math.max(0, Math.min(p, total - 1))),
  };
}

/** Números de página con «…» cuando hay muchas: 1 … 4 5 6 … 12 */
function numeros(actual: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i);
  const set = new Set([0, total - 1, actual - 1, actual, actual + 1].filter((n) => n >= 0 && n < total));
  const orden = [...set].sort((a, b) => a - b);
  return orden.flatMap((n, i) => (i > 0 && n - orden[i - 1] > 1 ? ["…" as const, n] : [n]));
}

export function Paginador({ pagina, total, cantidad, porPagina, irA, nombre = ["pieza", "piezas"] }: {
  pagina: number; total: number; cantidad: number; porPagina: number; irA: (p: number) => void; nombre?: [string, string];
}) {
  if (cantidad === 0) return null;
  const desde = pagina * porPagina + 1;
  const hasta = Math.min(cantidad, (pagina + 1) * porPagina);
  return (
    <nav className="paginador" aria-label="Páginas">
      <span className="tiny muted">
        {total > 1 ? `${desde}–${hasta} de ${cantidad} ${nombre[1]}` : `${cantidad} ${cantidad === 1 ? nombre[0] : nombre[1]}`}
      </span>
      {total > 1 && (
        <div className="pags">
          <button className="pag" onClick={() => irA(pagina - 1)} disabled={pagina === 0} aria-label="Página anterior" title="Página anterior"><Icon name="left" size={18} stroke={2.2} /></button>
          {numeros(pagina, total).map((n, i) =>
            n === "…" ? <span key={`e${i}`} className="pag-gap">…</span> : (
              <button key={n} className="pag" aria-current={n === pagina ? "page" : undefined} onClick={() => irA(n)}>{n + 1}</button>
            ),
          )}
          <button className="pag" onClick={() => irA(pagina + 1)} disabled={pagina === total - 1} aria-label="Página siguiente" title="Página siguiente"><Icon name="right" size={18} stroke={2.2} /></button>
        </div>
      )}
    </nav>
  );
}
