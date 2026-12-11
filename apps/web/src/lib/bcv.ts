// Tasa oficial del BCV desde bcv.today (pública, gratis, sin clave). Documentación: https://bcv.today/api/
const URL_TASA = "https://bcv.today/api/v1/rate.json";

export interface TasaBcv {
  usd: number;
  /** Día desde el que rige la tasa (fecha valor), AAAA-MM-DD. */
  fecha: string;
  /** Cuándo la capturó bcv.today, ISO. */
  capturada: string;
}

export async function traerTasaBcv(signal?: AbortSignal): Promise<TasaBcv> {
  const r = await fetch(URL_TASA, { cache: "no-store", signal });
  if (!r.ok) throw new Error(`bcv.today respondió ${r.status}`);
  const j = (await r.json()) as { USD?: number; effective_date?: string; date?: string; updated_at?: string };
  const usd = Number(j.USD);
  if (!isFinite(usd) || usd <= 0) throw new Error("bcv.today no trajo la tasa del dólar");
  return { usd, fecha: j.effective_date || j.date || "", capturada: j.updated_at || "" };
}
