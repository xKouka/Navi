"use client";
import { ROLES_INICIALES, puede as puedeRol, uid, type Nivel, type Rol, type Usuario } from "@navi/core";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabase } from "./repo";
import { useStore } from "./store";

/**
 * Quién entra y qué puede hacer.
 * - Con Supabase («google»): cada quien entra con su cuenta de Google y los usuarios y roles viven en la base,
 *   protegidos con reglas (RLS) en el servidor. Es seguridad de verdad.
 * - Sin Supabase («local»): usuarios con PIN guardados en este navegador. Ordena quién ve qué,
 *   pero alguien con acceso a la computadora podría saltárselo desde las herramientas del navegador.
 */
const KEY = "navi-caja:acceso";
const SESION = "navi-caja:sesion";
const INTENTOS = 5;
const BLOQUEO_MS = 30_000;
/** Marca que alguien acaba de entrar, para mandarlo a su pantalla de inicio. */
export const RECIEN_ENTRO = "navi-caja:recien";

interface Guardado { usuarios: Usuario[]; roles: Rol[] }

async function hashPin(sal: string, pin: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${sal}:${pin}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const nuevaSal = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");

export interface Acceso {
  modo: "local" | "google";
  /** Correo de Google de la sesión (modo google). */
  correo: string | null;
  /** ¿Ya hay al menos un usuario? Si no, toca crear el administrador. */
  hayUsuarios: boolean;
  listo: boolean;
  usuarios: Usuario[];
  roles: Rol[];
  usuario: Usuario | null;
  rol: Rol | null;
  /** ¿El usuario de la sesión llega a ese nivel en el módulo? */
  puede: (modulo: string, nivel?: Exclude<Nivel, "no">) => boolean;
  crearAdmin: (nombre: string, pin?: string) => Promise<void>;
  entrar: (id: string, pin: string) => Promise<"ok" | "mal" | "bloqueado">;
  bloqueadoHasta: number;
  salir: () => void;
  guardarUsuario: (u: { id?: string; nombre: string; rol: string; activo: boolean; email?: string | null }, pin?: string) => Promise<void>;
  borrarUsuario: (id: string) => Promise<void>;
  guardarRol: (r: Rol) => Promise<void>;
  borrarRol: (id: string) => Promise<void>;
}

const Ctx = createContext<Acceso | null>(null);

// Fecha local (Venezuela), no la de Greenwich: después de las 8 p. m. no se adelanta un día.
const hoyIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const deMiembro = (r: Record<string, unknown>): Usuario => ({
  id: r.id as string, nombre: r.nombre as string, email: (r.email as string)?.toLowerCase() ?? null, rol: r.rol as string,
  activo: !!r.activo, creadoEl: (r.creado_el as string) ?? hoyIso(),
});
const deRol = (r: Record<string, unknown>): Rol => ({ id: r.id as string, nombre: r.nombre as string, admin: !!r.admin, permisos: (r.permisos as Rol["permisos"]) ?? {} });

export function AccesoProvider({ children }: { children: ReactNode }) {
  const sb = supabase();
  const { correo, salir: salirGoogle } = useStore();
  const modo: Acceso["modo"] = sb ? "google" : "local";
  const [g, setG] = useState<Guardado>({ usuarios: [], roles: ROLES_INICIALES });
  const [hayUsuarios, setHayUsuarios] = useState(false);
  const [sesion, setSesion] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  const [fallos, setFallos] = useState(0);
  const [bloqueadoHasta, setBloqueadoHasta] = useState(0);
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    if (sb) {
      // Lo que la base deje ver: si la persona no es miembro, las listas llegan vacías.
      Promise.all([sb.from("miembros").select("*").order("creado_el"), sb.from("roles").select("*"), sb.rpc("hay_miembros")]).then(([m, r, h]) => {
        setG({ usuarios: (m.data ?? []).map(deMiembro), roles: r.data?.length ? r.data.map(deRol) : ROLES_INICIALES });
        setHayUsuarios(!!h.data);
        setListo(true);
      });
      return;
    }
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(KEY);
        const n = raw ? (JSON.parse(raw) as Guardado) : null;
        if (n) setG(n);
        setHayUsuarios(!!n?.usuarios.length);
        setSesion(localStorage.getItem(SESION));
      } finally {
        setListo(true);
      }
    });
  }, [sb, correo, vuelta]);

  // Lo último guardado, para que varios cambios seguidos no se pisen entre sí.
  const gRef = useRef(g);
  useEffect(() => {
    gRef.current = g;
  }, [g]);
  const guardarLocal = useCallback((n: Guardado) => {
    gRef.current = n;
    setG(n);
    setHayUsuarios(n.usuarios.length > 0);
    localStorage.setItem(KEY, JSON.stringify(n));
  }, []);
  const recargar = () => setVuelta((v) => v + 1);
  const abrirSesion = (id: string | null) => {
    if (id) sessionStorage.setItem(RECIEN_ENTRO, id);
    setSesion(id);
    if (id) localStorage.setItem(SESION, id);
    else localStorage.removeItem(SESION);
  };
  const falla = (e: { message: string } | null) => {
    if (e) throw new Error(e.message);
  };

  const usuario = (sb ? g.usuarios.find((u) => u.email === correo && u.activo) : g.usuarios.find((u) => u.id === sesion && u.activo)) ?? null;
  const rol = usuario ? g.roles.find((r) => r.id === usuario.rol) ?? null : null;

  const valor = useMemo<Acceso>(
    () => ({
      modo,
      correo,
      hayUsuarios,
      listo,
      usuarios: g.usuarios,
      roles: g.roles,
      usuario,
      rol,
      bloqueadoHasta,
      puede: (modulo, nivel = "ver") => puedeRol(rol, modulo, nivel),
      async crearAdmin(nombre, pin) {
        if (sb) {
          const { error } = await sb.from("miembros").insert({ email: correo, nombre: nombre.trim(), rol: "admin" });
          falla(error);
          // Antes de ser miembro la base no le dejaba ver nada: se recarga para traer los datos.
          return window.location.reload();
        }
        const sal = nuevaSal();
        const u: Usuario = { id: uid(), nombre: nombre.trim(), rol: "admin", sal, pinHash: await hashPin(sal, pin!), activo: true, creadoEl: hoyIso() };
        guardarLocal({ ...gRef.current, usuarios: [u] });
        abrirSesion(u.id);
      },
      async entrar(id, pin) {
        if (Date.now() < bloqueadoHasta) return "bloqueado";
        const u = g.usuarios.find((x) => x.id === id && x.activo);
        if (u?.sal && (await hashPin(u.sal, pin)) === u.pinHash) {
          setFallos(0);
          abrirSesion(u.id);
          return "ok";
        }
        const n = fallos + 1;
        setFallos(n);
        if (n >= INTENTOS) {
          setFallos(0);
          setBloqueadoHasta(Date.now() + BLOQUEO_MS);
          return "bloqueado";
        }
        return "mal";
      },
      salir: () => {
        abrirSesion(null);
        void salirGoogle?.();
      },
      async guardarUsuario(datos, pin) {
        const antes = gRef.current.usuarios.find((u) => u.id === datos.id);
        if (sb) {
          const fila = { nombre: datos.nombre.trim(), rol: datos.rol, activo: datos.activo, email: datos.email?.trim().toLowerCase() };
          const { error } = antes ? await sb.from("miembros").update(fila).eq("id", antes.id) : await sb.from("miembros").insert(fila);
          falla(error);
          return recargar();
        }
        const sal = pin ? nuevaSal() : antes?.sal ?? nuevaSal();
        const u: Usuario = {
          id: antes?.id ?? uid(),
          nombre: datos.nombre.trim(),
          rol: datos.rol,
          activo: datos.activo,
          sal,
          pinHash: pin ? await hashPin(sal, pin) : antes!.pinHash,
          creadoEl: antes?.creadoEl ?? hoyIso(),
        };
        guardarLocal({ ...gRef.current, usuarios: antes ? gRef.current.usuarios.map((x) => (x.id === u.id ? u : x)) : [...gRef.current.usuarios, u] });
      },
      async borrarUsuario(id) {
        if (sb) {
          falla((await sb.from("miembros").delete().eq("id", id)).error);
          return recargar();
        }
        guardarLocal({ ...gRef.current, usuarios: gRef.current.usuarios.filter((u) => u.id !== id) });
      },
      async guardarRol(r) {
        if (sb) {
          setG((x) => ({ ...x, roles: x.roles.some((y) => y.id === r.id) ? x.roles.map((y) => (y.id === r.id ? r : y)) : [...x.roles, r] }));
          falla((await sb.from("roles").upsert({ id: r.id, nombre: r.nombre, admin: r.admin, permisos: r.permisos })).error);
          return;
        }
        guardarLocal({ ...gRef.current, roles: gRef.current.roles.some((x) => x.id === r.id) ? gRef.current.roles.map((x) => (x.id === r.id ? r : x)) : [...gRef.current.roles, r] });
      },
      async borrarRol(id) {
        if (sb) {
          falla((await sb.from("roles").delete().eq("id", id)).error);
          return recargar();
        }
        guardarLocal({ ...gRef.current, roles: gRef.current.roles.filter((r) => r.id !== id) });
      },
    }),
    [modo, correo, hayUsuarios, listo, g, usuario, rol, bloqueadoHasta, fallos, guardarLocal, sb, salirGoogle],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useAcceso() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAcceso fuera de AccesoProvider");
  return v;
}

/** Quién puede tocar qué: atajo para las pantallas. */
export function usePermiso(modulo: string) {
  const { puede } = useAcceso();
  return { ver: puede(modulo, "ver"), editar: puede(modulo, "editar") };
}

/** Cuántos administradores activos quedan si se aplica un cambio. */
export const adminsActivos = (usuarios: Usuario[], roles: Rol[]) =>
  usuarios.filter((u) => u.activo && roles.find((r) => r.id === u.rol)?.admin).length;
