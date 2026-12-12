"use client";
import { fiadosDe, fmtCorta, fmtLarga, fmtNum, moduloDeRuta, stockDe } from "@navi/core";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { RECIEN_ENTRO, useAcceso } from "@/lib/acceso";
import { esperando, usePedidosWeb } from "@/lib/pedidosWeb";
import { useStore } from "@/lib/store";
import { Icon, type IconName } from "./Icon";
import { TasaSheet } from "./TasaSheet";

type Hoja = { href: string; label: string };
type Item = { href: string; icon: IconName; label: string } | { grupo: string; icon: IconName; label: string; hojas: Hoja[] };

/** El menú: páginas sueltas y grupos de páginas del mismo tema que se abren como un desplegable. */
const MENU: Item[] = [
  { href: "/", icon: "home", label: "Hoy" },
  { grupo: "ventas", icon: "receipt", label: "Ventas", hojas: [
    { href: "/ventas", label: "Historial de ventas" },
    { href: "/pedidos-web", label: "Pedidos web" },
    { href: "/fiados", label: "Fiados" },
    { href: "/clientes", label: "Clientes" },
  ] },
  { grupo: "inventario", icon: "package", label: "Inventario", hojas: [
    { href: "/stock", label: "Stock" },
    { href: "/compras", label: "Compras y pedidos" },
  ] },
  { grupo: "dinero", icon: "wallet", label: "Dinero", hojas: [
    { href: "/cierre", label: "Cierre de semana" },
    { href: "/cuentas", label: "Cuentas 50/30/20" },
    { href: "/gastos", label: "Gastos" },
  ] },
  { href: "/reportes", icon: "chart", label: "Reportes" },
  { grupo: "ajustes", icon: "gear", label: "Ajustes", hojas: [
    { href: "/ajustes", label: "Ajustes generales" },
    { href: "/textos", label: "Textos de WhatsApp" },
    { href: "/usuarios", label: "Usuarios y permisos" },
  ] },
];

/** Pantallas que solo sirven para anotar: con «ver» no alcanza. */
const SOLO_EDITAR = (p: string) => p === "/vender" || p.startsWith("/compras/");

const activo = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { datos, hoy, bcv, salir: salirSupabase } = useStore();
  const { usuario, rol, puede, salir } = useAcceso();
  /** ¿Puede abrir esta ruta? */
  const permitido = (href: string) => {
    if (href === "/usuarios") return !!rol?.admin;
    const m = moduloDeRuta(href);
    return !m || puede(m.id, SOLO_EDITAR(href) ? "editar" : "ver");
  };
  const menu = MENU.flatMap((m): Item[] => {
    if (!("hojas" in m)) return permitido(m.href) ? [m] : [];
    const hojas = m.hojas.filter((h) => permitido(h.href));
    return hojas.length ? [{ ...m, hojas }] : [];
  });
  // Su pantalla de inicio: la primera del menú que puede ver (o Nueva venta si es lo único que tiene).
  const inicio = menu.map((m) => ("hojas" in m ? m.hojas[0].href : m.href))[0] ?? (permitido("/vender") ? "/vender" : null);
  const recienEntro = typeof window !== "undefined" && sessionStorage.getItem(RECIEN_ENTRO) === usuario?.id;
  const fuera = !permitido(path) || (recienEntro && path !== inicio);
  // Al entrar (o cambiar de usuario) se empieza en su inicio, no donde estaba el anterior.
  // Y si abre algo que no puede ver, se le lleva a su inicio sin mostrar nada.
  useEffect(() => {
    if (recienEntro && (path === inicio || !inicio)) sessionStorage.removeItem(RECIEN_ENTRO);
    if (fuera && inicio && inicio !== path) router.replace(inicio);
  });
  const [tasa, setTasa] = useState(false);
  const nFiados = useMemo(() => fiadosDe(datos, hoy).length, [datos, hoy]);
  const { pedidos: web } = usePedidosWeb(permitido("/pedidos-web"));
  const nWeb = useMemo(() => (web ?? []).filter(esperando).length, [web]);
  const nReponer = useMemo(() => stockDe(datos).filter((s) => s.producto.activo && s.estado !== "OK").length, [datos]);
  const grupoDe = (p: string) => MENU.find((m) => "hojas" in m && m.hojas.some((h) => activo(p, h.href))) as { grupo: string } | undefined;
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set(grupoDe(path)?.grupo ? [grupoDe(path)!.grupo] : []));
  // Al entrar a una página de un grupo cerrado, el grupo se abre solo.
  const [ultimo, setUltimo] = useState(path);
  if (ultimo !== path) {
    setUltimo(path);
    const g = grupoDe(path)?.grupo;
    if (g && !abiertos.has(g)) setAbiertos(new Set([g]));
  }
  // Como un acordeón: abrir un grupo cierra los demás, para que el menú siempre quepa en la pantalla.
  const alternar = (g: string) => setAbiertos((xs) => (xs.has(g) ? new Set() : new Set([g])));
  const contador = (href: string) =>
    href === "/fiados" && nFiados > 0 ? <span key={href} className="count bad">{nFiados}</span> : href === "/stock" && nReponer > 0 ? <span key={href} className="count warn">{nReponer}</span> : href === "/pedidos-web" && nWeb > 0 ? <span key={href} className="count warn">{nWeb}</span> : null;

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Menú">
        <div className="brand">Navi</div>
        <div className="brand-sub">Inventario y caja</div>
        {permitido("/vender") && (
          <Link href="/vender" className="btn-nueva" aria-current={activo(path, "/vender") ? "page" : undefined}>
            <Icon name="plus" size={22} stroke={2.4} /> Nueva venta
          </Link>
        )}
        <nav>
          {menu.map((m) => {
            if (!("hojas" in m))
              return (
                <Link key={m.href} href={m.href} className="side-link" aria-current={activo(path, m.href) ? "page" : undefined}>
                  <Icon name={m.icon} size={21} />
                  {m.label}
                </Link>
              );
            const abierto = abiertos.has(m.grupo);
            const dentro = m.hojas.some((h) => activo(path, h.href));
            return (
              <div key={m.grupo} className={`side-group${dentro ? " dentro" : ""}`}>
                <button className="side-link side-head" aria-expanded={abierto} aria-controls={`menu-${m.grupo}`} onClick={() => alternar(m.grupo)}>
                  <Icon name={m.icon} size={21} />
                  {m.label}
                  {!abierto && <span className="counts">{m.hojas.map((h) => contador(h.href))}</span>}
                  <span className="chev" aria-hidden="true"><Icon name="right" size={16} stroke={2.2} /></span>
                </button>
                {abierto && (
                  <div className="side-sub" id={`menu-${m.grupo}`}>
                    {m.hojas.map((h) => (
                      <Link key={h.href} href={h.href} className="side-link sub" aria-current={activo(path, h.href) ? "page" : undefined}>
                        {h.label}
                        {contador(h.href)}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <button className="side-tasa" onClick={() => setTasa(true)}>
          <small>{datos.ajustes.tasaFuente === "manual" ? "Tasa (a mano)" : "Tasa BCV oficial"}</small>
          <strong>
            {fmtNum(datos.ajustes.tasaHoy)} Bs <Icon name="swap" size={18} stroke={2} />
          </strong>
          <span>
            {bcv.estado === "error" ? "Sin conexión con el BCV" : datos.ajustes.tasaFecha ? `Vigente desde el ${fmtCorta(datos.ajustes.tasaFecha)}` : "Toca para ver"}
          </span>
        </button>
        <div className="side-user">
          <span className="avatar sm ok">{usuario?.nombre[0]?.toUpperCase()}</span>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="nm ellipsis">{usuario?.nombre}</div>
            <div className="rl ellipsis">{rol?.nombre ?? "Sin rol"} · {fmtLarga(hoy)}</div>
          </div>
          <button className="salir" onClick={() => { salir(); void salirSupabase?.(); }} aria-label="Cerrar sesión" title="Cerrar sesión"><Icon name="logout" size={18} stroke={2} /></button>
        </div>
      </aside>

      <main className="main">
        {!fuera ? children : !inicio ? (
          <div className="card empty" style={{ marginTop: 40, padding: 40 }}>
            <Icon name="alert" size={28} stroke={2} />
            <h2 className="h2 mt12">Tu usuario todavía no tiene acceso a nada</h2>
            <p className="small muted">Pídele a un administrador que te dé permisos en «Usuarios y permisos».</p>
          </div>
        ) : null}
      </main>

      {tasa && <TasaSheet onClose={() => setTasa(false)} />}
    </div>
  );
}
