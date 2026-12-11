"use client";
// Estado de la app: carga los datos una vez, aplica cada cambio al momento y lo guarda en segundo plano.
import {
  crearDevolucion, crearVentas, fmtUsd, isoDate, registrarAbono as abonoCore, saldarSiCubre, uid,
  type Ajustes, type Cierre, type Cliente, type Compra, type Datos, type Gasto, type Metodo, type NuevaDevolucion, type NuevaVenta, type Pedido, type Producto, type Venta,
} from "@navi/core";
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { traerTasaBcv } from "./bcv";
import { aplicar, repoLocal, repoSupabase, supabase, type Cambio, type Repo, type TablaBorrable } from "./repo";

interface Store {
  datos: Datos;
  hoy: string;
  modo: Repo["modo"];
  aviso: (texto: string) => void;
  vender: (n: Omit<NuevaVenta, "fecha" | "comprobante"> & { fecha?: string; captura?: Blob | null }) => Promise<Venta[]>;
  verComprobante: (ref: string) => Promise<string>;
  devolver: (n: Omit<NuevaDevolucion, "fecha" | "tasa"> & { fecha?: string; tasa?: number }) => Promise<Venta[]>;
  abonar: (a: { cliente: string; monto: number; metodo: Metodo | null; fecha?: string; notas?: string; captura?: Blob | null; tasa?: number }) => Promise<boolean>;
  guardarAjustes: (a: Partial<Ajustes>) => Promise<void>;
  guardarGasto: (g: Omit<Gasto, "id">) => Promise<void>;
  guardarCierre: (c: Cierre) => Promise<void>;
  guardarProducto: (p: Producto) => Promise<void>;
  guardarCliente: (c: Cliente) => Promise<void>;
  borrar: (tabla: TablaBorrable, id: string) => Promise<void>;
  /** Crea o edita un pedido con todas sus líneas. Devuelve su id. */
  guardarPedido: (p: NuevoPedido) => Promise<string>;
  recibirPedido: (id: string, fecha: string) => Promise<void>;
  borrarPedido: (id: string) => Promise<void>;
  salir?: () => Promise<void>;
  /** Correo de la sesión de Google (solo con Supabase). */
  correo: string | null;
  /** Estado de la tasa automática del BCV. */
  bcv: { estado: "cargando" | "ok" | "error"; capturada: string | null };
  actualizarTasa: (forzar?: boolean) => Promise<void>;
}

export interface NuevoPedido {
  id?: string;
  fecha: string;
  proveedor: string;
  pagadoEn: Pedido["pagadoEn"];
  tasa: number | null;
  recibidoEl: string | null;
  notas: string;
  lineas: { codigo: string; cantidad: number; costo: number }[];
  /** Envío en $; si es 0 no se anota gasto. */
  envio: number;
  /** Si el costo de una pieza cambió, actualizarlo en el producto. */
  actualizarCostos: boolean;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore fuera de DataProvider");
  return s;
}

export function DataProvider({ children, login }: { children: ReactNode; login: (props: { onDone: () => void }) => ReactNode }) {
  const sb = supabase();
  const [session, setSession] = useState<Session | null | undefined>(sb ? undefined : null);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [hoy, setHoy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ texto: string; n: number } | null>(null);
  const [repo, setRepo] = useState<Repo | null>(null);

  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  useEffect(() => {
    if (sb && !session) return;
    const r = sb ? repoSupabase(sb) : repoLocal();
    r.cargar().then(
      (d) => {
        setHoy(isoDate(new Date()));
        setRepo(r);
        setDatos(d);
      },
      (e: Error) => setError(e.message),
    );
  }, [sb, session]);

  const aviso = useCallback((texto: string) => setToast((t) => ({ texto, n: (t?.n ?? 0) + 1 })), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const commit = useCallback(
    async (cambios: Cambio[]) => {
      setDatos((d) => (d ? aplicar(d, cambios) : d));
      try {
        await repo!.guardar(cambios);
      } catch (e) {
        aviso("No se pudo guardar. Revisa la conexión e inténtalo otra vez.");
        repo!.cargar().then(setDatos);
        throw e;
      }
    },
    [aviso, repo],
  );

  // ---- tasa BCV automática (bcv.today) ----
  const [bcv, setBcv] = useState<Store["bcv"]>({ estado: "cargando", capturada: null });
  const actualizarTasa = useCallback(
    async (forzar = false) => {
      if (!datos) return;
      setBcv((b) => ({ ...b, estado: "cargando" }));
      try {
        const t = await traerTasaBcv();
        setBcv({ estado: "ok", capturada: t.capturada });
        const a = datos.ajustes;
        // Una tasa escrita a mano se respeta hasta que el BCV publique una con fecha valor más nueva.
        const manualVigente = a.tasaFuente === "manual" && !!a.tasaFecha && t.fecha <= a.tasaFecha;
        // El BCV publica en la tarde la tasa de mañana: se usa desde su fecha valor, no antes.
        if (!t.fecha || (!forzar && t.fecha > isoDate(new Date()))) return;
        const cambia = a.tasaHoy !== t.usd || a.tasaFecha !== t.fecha || a.tasaFuente !== "bcv";
        if (cambia && (forzar || !manualVigente)) {
          setDatos((d) => (d ? { ...d, ajustes: { ...d.ajustes, tasaHoy: t.usd, tasaFecha: t.fecha, tasaFuente: "bcv" } } : d));
          await repo!.guardarTasaBcv(t.usd, t.fecha);
        }
      } catch {
        setBcv((b) => ({ ...b, estado: "error" }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [datos?.ajustes, repo],
  );
  const actualizarRef = useRef(actualizarTasa);
  useEffect(() => { actualizarRef.current = actualizarTasa; }, [actualizarTasa]);
  const listo = !!datos && !!repo;
  useEffect(() => {
    if (!listo) return;
    let ultima = 0;
    const revisar = () => {
      if (document.visibilityState !== "visible" || Date.now() - ultima < 30 * 60_000) return;
      ultima = Date.now();
      actualizarRef.current();
    };
    revisar();
    // La fecha de hoy se recalcula sola: una pestaña abierta desde anoche no anota ventas con la fecha de ayer.
    const alDia = () => setHoy(isoDate(new Date()));
    document.addEventListener("visibilitychange", alDia);
    const idDia = setInterval(alDia, 60_000);
    const id = setInterval(revisar, 5 * 60_000);
    document.addEventListener("visibilitychange", revisar);
    return () => {
      clearInterval(id); clearInterval(idDia);
      document.removeEventListener("visibilitychange", revisar);
      document.removeEventListener("visibilitychange", alDia);
    };
  }, [listo]);


  const store = useMemo<Store | null>(() => {
    if (!datos || !hoy || !repo) return null;
    // Si el nombre ya existe con otras mayúsculas («ana» y «Ana»), se usa el que ya está guardado.
    const nombreDe = (nombre: string) => {
      const n = nombre.trim().replace(/\s+/g, " ");
      return datos.clientes.find((c) => c.nombre.toLowerCase() === n.toLowerCase())?.nombre
        ?? datos.ventas.find((v) => v.cliente.trim().toLowerCase() === n.toLowerCase())?.cliente.trim()
        ?? n;
    };
    // Después de una devolución o de borrar una venta fiada, lo abonado puede cubrir lo que queda: entonces se salda.
    const saldar = (d: Datos, cliente: string): Cambio[] => {
      const r = cliente ? saldarSiCubre(d, cliente, hoy) : null;
      if (!r) return [];
      if (r.sobra > 0) aviso(`La deuda de ${cliente} quedó saldada. Abonó ${fmtUsd(r.sobra)} de más: devuélveselo.`);
      else aviso(`La deuda de ${cliente} quedó saldada.`);
      return [{ tipo: "ventas", filas: r.ventas }, { tipo: "abonos", filas: r.abonos }];
    };
    const nuevoCliente = (nombre: string): Cambio[] =>
      nombre.trim() && !datos.clientes.some((c) => c.nombre.toLowerCase() === nombre.trim().toLowerCase())
        ? [{ tipo: "clientes", filas: [{ nombre: nombre.trim(), telefono: null }] }]
        : [];
    return {
      datos,
      hoy,
      modo: repo.modo,
      aviso,
      verComprobante: (ref) => repo.verComprobante(ref),
      async vender({ captura, ...n }) {
        // La captura se sube primero; si falla, no se guarda la venta y se puede reintentar.
        const comprobante = captura && !n.fiado ? await repo.subirComprobante(captura) : null;
        const cliente = nombreDe(n.cliente);
        const ventas = crearVentas({ ...n, cliente, fecha: n.fecha || hoy, comprobante }, datos.productos, datos.ajustes);
        await commit([...nuevoCliente(cliente), { tipo: "ventas", filas: ventas }]);
        return ventas;
      },
      async devolver(n) {
        const filas = crearDevolucion(datos, { ...n, fecha: n.fecha || hoy, tasa: n.tasa || datos.ajustes.tasaHoy });
        const original = datos.ventas.find((v) => v.id === n.ventaId);
        const extra = original?.estado === "Fiado" ? saldar({ ...datos, ventas: [...datos.ventas, ...filas] }, original.cliente) : [];
        await commit([{ tipo: "ventas", filas }, ...extra]);
        return filas;
      },
      async abonar({ captura, ...a }) {
        const comprobante = captura ? await repo.subirComprobante(captura) : null;
        const r = abonoCore(datos, { ...a, cliente: nombreDe(a.cliente), fecha: a.fecha || hoy, tasa: a.tasa || datos.ajustes.tasaHoy, comprobante });
        // Primero las ventas y al final los abonos: si algo falla a mitad, la deuda nunca se ve más grande de lo que es.
        await commit([
          ...(r.ventasPagadas.length ? [{ tipo: "ventas" as const, filas: r.ventasPagadas }] : []),
          { tipo: "abonos", filas: [...r.abonosSaldados, r.abono] },
        ]);
        return r.saldada;
      },
      async guardarAjustes(a) {
        await commit([{ tipo: "ajustes", valor: { ...datos.ajustes, ...a } }]);
      },
      async guardarGasto(g) {
        await commit([{ tipo: "gastos", filas: [{ ...g, id: uid() }] }]);
      },
      async guardarCierre(c) {
        await commit([{ tipo: "cierres", filas: [c] }]);
      },
      async guardarProducto(p) {
        await commit([{ tipo: "productos", filas: [p] }]);
      },
      async guardarCliente(c) {
        await commit([{ tipo: "clientes", filas: [c] }]);
      },
      async borrar(tabla, id) {
        // Al borrar una venta se van también sus devoluciones (en Supabase lo hace la base sola).
        const ids = tabla === "ventas" ? [id, ...datos.ventas.filter((v) => v.devolucionDe === id).map((v) => v.id)] : [id];
        const v = tabla === "ventas" ? datos.ventas.find((x) => x.id === id) : undefined;
        const extra = v?.estado === "Fiado" ? saldar({ ...datos, ventas: datos.ventas.filter((x) => !ids.includes(x.id)) }, v.cliente) : [];
        await commit([{ tipo: "borrar", tabla, ids }, ...extra]);
      },
      async guardarPedido(n) {
        const id = n.id ?? uid();
        const antes = datos.pedidos.find((p) => p.id === id);
        const viejas = datos.compras.filter((c) => c.pedido === id);
        const tasa = n.pagadoEn === "Bs" ? n.tasa : null;
        const lineas: Compra[] = n.lineas
          .filter((l) => l.cantidad > 0)
          .map((l) => ({
            id: viejas.find((v) => v.codigo === l.codigo)?.id ?? uid(),
            fecha: n.fecha, proveedor: n.proveedor, codigo: l.codigo, cantidad: l.cantidad, costo: l.costo, tasa, notas: "", pedido: id,
          }));
        const quitar = viejas.filter((v) => !lineas.some((l) => l.id === v.id)).map((v) => v.id);
        let gastoEnvio = antes?.gastoEnvio ?? null;
        const cambios: Cambio[] = [];
        if (n.envio > 0) {
          gastoEnvio ??= uid();
          cambios.push({ tipo: "gastos", filas: [{ id: gastoEnvio, fecha: n.fecha, concepto: `Envío del pedido a ${n.proveedor.replace(/, C\. A\.$/, "")}`, tipo: "Delivery / envíos", pagadoEn: "$", monto: n.envio, tasa: null, notas: "" }] });
        } else if (gastoEnvio) {
          cambios.push({ tipo: "borrar", tabla: "gastos", ids: [gastoEnvio] });
          gastoEnvio = null;
        }
        const pedido: Pedido = { id, fecha: n.fecha, proveedor: n.proveedor, pagadoEn: n.pagadoEn, tasa, gastoEnvio, recibidoEl: n.recibidoEl, notas: n.notas };
        const productos = n.actualizarCostos
          ? n.lineas.flatMap((l) => {
              const p = datos.productos.find((x) => x.codigo === l.codigo);
              return p && Math.abs(p.costo - l.costo) > 0.0001 ? [{ ...p, costo: l.costo }] : [];
            })
          : [];
        await commit([
          { tipo: "pedidos", filas: [pedido] },
          { tipo: "compras", filas: lineas },
          ...(quitar.length ? [{ tipo: "borrar" as const, tabla: "compras" as const, ids: quitar }] : []),
          ...cambios,
          ...(productos.length ? [{ tipo: "productos" as const, filas: productos }] : []),
        ]);
        return id;
      },
      async recibirPedido(id, fecha) {
        const p = datos.pedidos.find((x) => x.id === id);
        if (p) await commit([{ tipo: "pedidos", filas: [{ ...p, recibidoEl: fecha }] }]);
      },
      async borrarPedido(id) {
        const p = datos.pedidos.find((x) => x.id === id);
        if (!p) return;
        await commit([
          { tipo: "borrar", tabla: "compras", ids: datos.compras.filter((c) => c.pedido === id).map((c) => c.id) },
          ...(p.gastoEnvio ? [{ tipo: "borrar" as const, tabla: "gastos" as const, ids: [p.gastoEnvio] }] : []),
          { tipo: "borrar", tabla: "pedidos", ids: [id] },
        ]);
      },
      salir: sb ? async () => void (await sb.auth.signOut()) : undefined,
      correo: session?.user.email?.toLowerCase() ?? null,
      bcv,
      actualizarTasa,
    };
  }, [datos, hoy, repo, aviso, commit, sb, bcv, actualizarTasa, session]);

  if (sb && session === null) return <>{login({ onDone: () => undefined })}</>;
  if (error)
    return (
      <div className="splash" style={{ color: "var(--cream)", padding: 24, textAlign: "center" }}>
        <div>
          <span>Navi</span>
          <p>No se pudieron cargar los datos: {error}</p>
        </div>
      </div>
    );
  if (!store)
    return (
      <div className="splash" aria-busy="true">
        <span>Navi</span>
      </div>
    );
  return (
    <Ctx.Provider value={store}>
      {children}
      {toast && (
        <div className="toast" role="status">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
          {toast.texto}
        </div>
      )}
    </Ctx.Provider>
  );
}
