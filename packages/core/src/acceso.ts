/** Usuarios, roles y permisos de la app. */

export type Nivel = "no" | "ver" | "editar";

export interface Modulo {
  id: string;
  nombre: string;
  /** Rutas que pertenecen al módulo. */
  rutas: string[];
  /** Niveles que tienen sentido: una pantalla que solo sirve para anotar no tiene «ver». */
  niveles: readonly Nivel[];
  grupo: string;
}

const TODOS: readonly Nivel[] = ["no", "ver", "editar"];

export const MODULOS: readonly Modulo[] = [
  { id: "hoy", nombre: "Hoy", rutas: ["/"], niveles: ["no", "ver"], grupo: "General" },
  { id: "vender", nombre: "Nueva venta", rutas: ["/vender"], niveles: ["no", "editar"], grupo: "Ventas" },
  { id: "ventas", nombre: "Historial de ventas", rutas: ["/ventas", "/pedidos-web"], niveles: TODOS, grupo: "Ventas" },
  { id: "fiados", nombre: "Fiados y abonos", rutas: ["/fiados"], niveles: TODOS, grupo: "Ventas" },
  { id: "clientes", nombre: "Clientes", rutas: ["/clientes"], niveles: TODOS, grupo: "Ventas" },
  { id: "stock", nombre: "Stock y productos", rutas: ["/stock"], niveles: TODOS, grupo: "Inventario" },
  { id: "compras", nombre: "Compras y pedidos", rutas: ["/compras"], niveles: TODOS, grupo: "Inventario" },
  { id: "cierre", nombre: "Cierre de semana", rutas: ["/cierre"], niveles: TODOS, grupo: "Dinero" },
  { id: "cuentas", nombre: "Cuentas 50/30/20", rutas: ["/cuentas"], niveles: ["no", "ver"], grupo: "Dinero" },
  { id: "gastos", nombre: "Gastos", rutas: ["/gastos"], niveles: TODOS, grupo: "Dinero" },
  { id: "reportes", nombre: "Reportes", rutas: ["/reportes"], niveles: ["no", "ver"], grupo: "Dinero" },
  { id: "ajustes", nombre: "Ajustes y tasa", rutas: ["/ajustes", "/textos"], niveles: ["no", "editar"], grupo: "Ajustes" },
];

export type Permisos = Record<string, Nivel>;

export interface Rol {
  id: string;
  nombre: string;
  /** Un administrador puede todo, incluso manejar usuarios y roles. */
  admin: boolean;
  permisos: Permisos;
}

export interface Usuario {
  id: string;
  nombre: string;
  rol: string;
  /** Correo de Google con el que entra (cuando la app usa Supabase). */
  email?: string | null;
  /** SHA-256 de sal + PIN, solo en el modo sin Supabase. El PIN nunca se guarda tal cual. */
  pinHash?: string;
  sal?: string;
  activo: boolean;
  creadoEl: string;
}

const todo = (n: Nivel): Permisos => Object.fromEntries(MODULOS.map((m) => [m.id, m.niveles.includes(n) ? n : m.niveles.at(-1)!]));

export const ROLES_INICIALES: Rol[] = [
  { id: "admin", nombre: "Administrador", admin: true, permisos: todo("editar") },
  {
    id: "vendedor",
    nombre: "Vendedor",
    admin: false,
    permisos: { hoy: "ver", vender: "editar", ventas: "ver", fiados: "editar", clientes: "editar", stock: "ver", compras: "no", cierre: "no", cuentas: "no", gastos: "no", reportes: "no", ajustes: "no" },
  },
  {
    id: "mirar",
    nombre: "Solo mirar",
    admin: false,
    permisos: { ...Object.fromEntries(MODULOS.map((m) => [m.id, m.niveles.includes("ver") ? "ver" : "no"])) },
  },
];

/** El módulo al que pertenece una ruta, o null si es libre (por ejemplo, la de usuarios la maneja aparte). */
export function moduloDeRuta(ruta: string): Modulo | null {
  let mejor: Modulo | null = null;
  let largo = -1;
  for (const m of MODULOS)
    for (const r of m.rutas) {
      const coincide = r === "/" ? ruta === "/" : ruta === r || ruta.startsWith(r + "/");
      if (coincide && r.length > largo) {
        mejor = m;
        largo = r.length;
      }
    }
  return mejor;
}

const ORDEN: Record<Nivel, number> = { no: 0, ver: 1, editar: 2 };

/** ¿El rol llega al nivel pedido en el módulo? */
export function puede(rol: Rol | null | undefined, modulo: string, nivel: Exclude<Nivel, "no"> = "ver"): boolean {
  if (!rol) return false;
  if (rol.admin) return true;
  return ORDEN[rol.permisos[modulo] ?? "no"] >= ORDEN[nivel];
}

export const pinValido = (pin: string) => /^\d{4,6}$/.test(pin);

/** Única cuenta que puede ser administradora cuando la app usa Supabase. */
export const CORREO_ADMIN = "navi.accesoriosinfo@gmail.com";
