// Dónde se guardan los datos. Sin Supabase configurado, todo queda en este navegador (modo local, con datos inventados).
// Con NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY, se guarda en Supabase y lo ven los dos.
import { AJUSTES_INICIALES, migrarPedidos, type Datos } from "@navi/core";
import { aplicar, type Repo } from "@navi/datos";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export * from "@navi/datos";

const KEY = "navi-caja:v1";
const VACIO: Omit<Datos, "ajustes"> = { productos: [], ventas: [], compras: [], pedidos: [], gastos: [], abonos: [], cierres: [], clientes: [], proveedores: [] };

const aDataUrl = (b: Blob) =>
  new Promise<string>((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => mal(r.error);
    r.readAsDataURL(b);
  });

export function repoLocal(): Repo {
  return {
    modo: "local",
    subirComprobante: (img) => aDataUrl(img instanceof ArrayBuffer ? new Blob([img]) : img),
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

let cliente: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // NEXT_PUBLIC_NAVI_LOCAL=1 arranca la copia de prueba con los datos en el navegador, sin tocar Supabase.
  if (!url || !key || process.env.NEXT_PUBLIC_NAVI_LOCAL === "1") return null;
  cliente ??= createClient(url, key);
  return cliente;
}
