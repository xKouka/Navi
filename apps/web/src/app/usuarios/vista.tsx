"use client";
import { MODULOS, fmtCorta, pinValido, uid, type Nivel, type Rol, type Usuario } from "@navi/core";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { TopBar } from "@/components/TopBar";
import { Sheet, Switch } from "@/components/ui";
import { adminsActivos, useAcceso } from "@/lib/acceso";
import { CORREO_ADMIN } from "@navi/core";
import { useStore } from "@/lib/store";

const NIVEL: Record<Nivel, string> = { no: "No", ver: "Ver", editar: "Editar" };
const GRUPOS = [...new Set(MODULOS.map((m) => m.grupo))];

export default function Usuarios() {
  const { usuarios, roles, usuario, rol, borrarUsuario, modo } = useAcceso();
  const { aviso } = useStore();
  const [editar, setEditar] = useState<Usuario | "nuevo" | null>(null);
  const [borrar, setBorrar] = useState<Usuario | null>(null);
  const [nuevoRol, setNuevoRol] = useState(false);
  const [verRol, setVerRol] = useState<string | null>(null);

  if (!rol?.admin)
    return <div className="card empty" style={{ marginTop: 40 }}>Solo un administrador puede manejar usuarios y permisos.</div>;


  return (
    <>
      <TopBar title="Usuarios y permisos" sub={modo === "google" ? "Quién entra con su correo y qué puede ver o cambiar cada uno." : "Quién entra a la app con su PIN y qué puede ver o cambiar cada uno."}>
        <button className="btn sm" style={{ marginTop: 2 }} onClick={() => setEditar("nuevo")}><Icon name="plus" size={16} stroke={2.4} />Nuevo usuario</button>
      </TopBar>

      <section className="card" style={{ padding: 24 }}>
        <h2 className="h2">Usuarios</h2>
        <table className="table mt12">
          <thead><tr><th>Nombre</th><th>Rol</th><th>Desde</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {usuarios.map((u) => {
              const r = roles.find((x) => x.id === u.rol);
              return (
                <tr key={u.id}>
                  <td>
                    <div className="row" style={{ gap: 10 }}>
                      <span className="avatar sm ok">{u.nombre[0]?.toUpperCase()}</span>
                      <span className="bold">{u.nombre}</span>
                      {u.id === usuario?.id && <span className="pill md">Tú</span>}
                      {u.email && <span className="tiny muted">{u.email}</span>}
                    </div>
                  </td>
                  <td>{r ? <span className={`pill md${r.admin ? " ok" : ""}`}>{r.nombre}</span> : <span className="pill md bad">Sin rol</span>}</td>
                  <td className="small muted">{fmtCorta(u.creadoEl)}</td>
                  <td>{u.activo ? <span className="pill md ok"><Icon name="okc" size={12} stroke={2.2} />Activo</span> : <span className="pill md">Pausado</span>}</td>
                  <td className="r">
                    <div className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                      <button className="btn light sm" onClick={() => setEditar(u)}>Editar</button>
                      {u.id !== usuario?.id && u.email !== CORREO_ADMIN && (
                        <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => setBorrar(u)} aria-label={`Borrar a ${u.nombre}`} title={`Borrar a ${u.nombre}`}><Icon name="trash" size={16} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="mt16">
        <div className="row between" style={{ marginBottom: 12 }}>
          <div>
            <h2 className="h2">Roles</h2>
            <p className="small muted" style={{ margin: "4px 0 0" }}>Toca un rol para ver y cambiar lo que puede hacer.</p>
          </div>
        </div>
        <div className="roles-grid">
          {roles.map((r) => <RolCard key={r.id} rol={r} usuarios={usuarios.filter((u) => u.rol === r.id)} onClick={() => setVerRol(r.id)} />)}
          <button className="rol-card nuevo" onClick={() => setNuevoRol(true)}>
            <span className="rol-ico"><Icon name="plus" size={22} stroke={2.4} /></span>
            <span className="bold">Nuevo rol</span>
            <span className="tiny muted">Parte de uno que ya existe y ajústalo.</span>
          </button>
        </div>
      </section>

      {editar && <UsuarioSheet usuario={editar === "nuevo" ? null : editar} onClose={() => setEditar(null)} />}
      {nuevoRol && <RolSheet onClose={() => setNuevoRol(false)} onCreado={setVerRol} />}
      {verRol && roles.some((r) => r.id === verRol) && <PermisosSheet rolId={verRol} onClose={() => setVerRol(null)} />}
      {borrar && (
        <Sheet title={`¿Borrar a ${borrar.nombre}?`} onClose={() => setBorrar(null)}>
          <p style={{ marginTop: 0 }}>Ya no podrá entrar a la app. Lo que anotó se queda tal cual.</p>
          {roles.find((r) => r.id === borrar.rol)?.admin && adminsActivos(usuarios.filter((u) => u.id !== borrar.id), roles) === 0 ? (
            <p className="small clay">No se puede: es el único administrador. Primero haz administrador a otra persona.</p>
          ) : (
            <div className="row mt16">
              <button className="btn light grow" onClick={() => setBorrar(null)}>Cancelar</button>
              <button className="btn grow" style={{ background: "var(--clay)" }} onClick={() => { borrarUsuario(borrar.id); aviso(`${borrar.nombre} ya no tiene acceso`); setBorrar(null); }}>Borrar</button>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}

function UsuarioSheet({ usuario: u, onClose }: { usuario: Usuario | null; onClose: () => void }) {
  const { usuarios, roles, usuario: yo, guardarUsuario, modo } = useAcceso();
  const google = modo === "google";
  const [email, setEmail] = useState(u?.email ?? "");
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const emailRepetido = usuarios.some((x) => x.id !== u?.id && x.email && x.email === email.trim().toLowerCase());
  const { aviso } = useStore();
  const [nombre, setNombre] = useState(u?.nombre ?? "");
  const [rolId, setRolId] = useState(u?.rol ?? roles.find((r) => !r.admin)?.id ?? "admin");
  // Con Supabase solo la cuenta de Navi es administradora: a nadie más se le ofrece ese rol.
  const esCuentaAdmin = google && u?.email === CORREO_ADMIN;
  const rolesElegibles = google ? (esCuentaAdmin ? roles.filter((r) => r.admin) : roles.filter((r) => !r.admin)) : roles;
  const [activo, setActivo] = useState(u?.activo ?? true);
  const [pin, setPin] = useState("");
  const nuevo = !u;
  const repetido = usuarios.some((x) => x.id !== u?.id && x.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
  const despues = usuarios.map((x) => (x.id === u?.id ? { ...x, rol: rolId, activo } : x));
  const sinAdmin = !nuevo && adminsActivos(despues, roles) === 0;
  const errorPin = pin && !pinValido(pin) ? "El PIN lleva de 4 a 6 números." : "";
  const listo = nombre.trim() && !repetido && !sinAdmin && (google ? emailOk && !emailRepetido : nuevo ? pinValido(pin) : !pin || pinValido(pin));

  return (
    <Sheet title={nuevo ? "Nuevo usuario" : `Editar a ${u.nombre}`} onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!listo) return;
        await guardarUsuario({ id: u?.id, nombre, rol: rolId, activo, email: google ? email : undefined }, pin || undefined);
        aviso(nuevo ? `${nombre.trim()} ya puede entrar` : "Usuario guardado");
        onClose();
      }}>
        <label className="field">
          <span className="label">Nombre</span>
          <input className="input" autoFocus={nuevo} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          {repetido && <span className="tiny clay">Ya hay un usuario con ese nombre.</span>}
        </label>
        <div className="field mt12">
          <span className="label">Rol</span>
          <div className="roles-elegir">
            {rolesElegibles.map((r) => (
              <button type="button" key={r.id} className="chip" aria-pressed={rolId === r.id} onClick={() => setRolId(r.id)}>{r.nombre}</button>
            ))}
          </div>
          {esCuentaAdmin && <span className="tiny muted">Esta es la cuenta de administrador de Navi: su rol no se puede cambiar.</span>}
          {google && !esCuentaAdmin && <span className="tiny muted">Solo {CORREO_ADMIN} puede ser administrador.</span>}
        </div>
        {google ? (
          <label className="field mt12">
            <span className="label">Correo</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@gmail.com" disabled={!nuevo && u.id === yo?.id} />
            {emailRepetido && <span className="tiny clay">Ese correo ya está en la lista.</span>}
            {nuevo && <span className="tiny muted">Con ese correo podrá entrar a la app: le llega un enlace para entrar.</span>}
          </label>
        ) : (
        <label className="field mt12">
          <span className="label">{nuevo ? "PIN para entrar (4 a 6 números)" : "PIN nuevo (déjalo vacío para no cambiarlo)"}</span>
          <input className="input num" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoComplete="new-password" />
          {errorPin && <span className="tiny clay">{errorPin}</span>}
          {nuevo && <span className="tiny muted">Díselo en persona. Luego lo puede usar para entrar en esta computadora.</span>}
        </label>
        )}
        {!nuevo && u.id !== yo?.id && !esCuentaAdmin && (
          <div className="row between mt12">
            <span style={{ fontSize: 13, fontWeight: 600 }}>{activo ? "Puede entrar" : "Pausado: no puede entrar"}</span>
            <Switch on={activo} onChange={setActivo} label="Activo" />
          </div>
        )}
        {sinAdmin && <p className="small clay">Tiene que quedar al menos un administrador activo.</p>}
        <button className="btn block lg mt16" disabled={!listo}>{nuevo ? "Crear usuario" : "Guardar cambios"}</button>
      </form>
    </Sheet>
  );
}

function RolSheet({ onClose, onCreado }: { onClose: () => void; onCreado: (id: string) => void }) {
  const { roles, guardarRol } = useAcceso();
  const { aviso } = useStore();
  const [nombre, setNombre] = useState("");
  const bases = roles.filter((r) => !r.admin);
  const [base, setBase] = useState<string | null>(bases[0]?.id ?? null);
  const repetido = roles.some((r) => r.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
  return (
    <Sheet title="Nuevo rol" onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!nombre.trim() || repetido) return;
        const b = roles.find((r) => r.id === base);
        const id = uid();
        void guardarRol({ id, nombre: nombre.trim(), admin: false, permisos: b ? { ...b.permisos } : Object.fromEntries(MODULOS.map((m) => [m.id, "no" as Nivel])) });
        aviso(`Rol «${nombre.trim()}» creado`);
        onClose();
        onCreado(id);
      }}>
        <label className="field">
          <span className="label">Nombre del rol</span>
          <input className="input" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Por ejemplo: Inventario" />
          {repetido && <span className="tiny clay">Ya hay un rol con ese nombre.</span>}
        </label>
        {bases.length > 0 && (
        <div className="field mt12">
          <span className="label">Empieza con los permisos de</span>
          <div className="roles-elegir">
            {bases.map((r) => (
              <button type="button" key={r.id} className="chip" aria-pressed={base === r.id} onClick={() => setBase(r.id)}>{r.nombre}</button>
            ))}
          </div>
        </div>
        )}
        <button className="btn block lg mt16" disabled={!nombre.trim() || repetido}>Crear rol</button>
      </form>
    </Sheet>
  );
}

const resumen = (r: Rol) => {
  const c = { editar: 0, ver: 0, no: 0 };
  for (const m of MODULOS) c[r.admin ? "editar" : (r.permisos[m.id] ?? "no")]++;
  return c;
};

function RolCard({ rol: r, usuarios, onClick }: { rol: Rol; usuarios: Usuario[]; onClick: () => void }) {
  const c = resumen(r);
  const total = MODULOS.length;
  return (
    <button className={`rol-card${r.admin ? " admin" : ""}`} onClick={onClick}>
      <div className="row between" style={{ width: "100%" }}>
        <span className="rol-ico"><Icon name={r.admin ? "gear" : c.editar ? "users" : "search"} size={20} stroke={2} /></span>
        <Icon name="right" size={18} stroke={2} />
      </div>
      <div style={{ textAlign: "left", width: "100%" }}>
        <div className="bold" style={{ fontSize: 16 }}>{r.nombre}</div>
        <div className="tiny muted" style={{ marginTop: 2 }}>
          {r.admin ? "Acceso a todo, también a usuarios y permisos" : `Edita ${c.editar} · Ve ${c.ver} · Sin acceso ${c.no}`}
        </div>
      </div>
      <div className="rol-barra" aria-hidden="true">
        <span className="e" style={{ width: `${(c.editar / total) * 100}%` }} />
        <span className="v" style={{ width: `${(c.ver / total) * 100}%` }} />
      </div>
      <div className="row" style={{ gap: 8, width: "100%" }}>
        <div className="avatares">
          {usuarios.slice(0, 4).map((u) => <span key={u.id} className="avatar sm ok" title={u.nombre}>{u.nombre[0]?.toUpperCase()}</span>)}
        </div>
        <span className="tiny muted">{usuarios.length ? `${usuarios.length} ${usuarios.length === 1 ? "usuario" : "usuarios"}` : "Nadie tiene este rol"}</span>
      </div>
    </button>
  );
}

function PermisosSheet({ rolId, onClose }: { rolId: string; onClose: () => void }) {
  const { roles, usuarios, guardarRol, borrarRol, guardarUsuario } = useAcceso();
  const { aviso } = useStore();
  const r = roles.find((x) => x.id === rolId)!;
  const otros = roles.filter((x) => x.id !== rolId);
  const [borrando, setBorrando] = useState(false);
  const [destino, setDestino] = useState<string | null>(otros.find((x) => !x.admin)?.id ?? null);
  const [nombre, setNombre] = useState(r.nombre);
  const suyos = usuarios.filter((u) => u.rol === r.id);
  const repetido = roles.some((x) => x.id !== r.id && x.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
  const cambiar = (modulo: string, n: Nivel) => void guardarRol({ ...r, permisos: { ...r.permisos, [modulo]: n } });
  const todos = (n: Nivel) => void guardarRol({ ...r, permisos: Object.fromEntries(MODULOS.map((m) => [m.id, m.niveles.includes(n) ? n : n === "editar" && m.niveles.includes("ver") ? "ver" : "no"])) });
  const renombrar = () => {
    if (!nombre.trim() || repetido || nombre.trim() === r.nombre) return setNombre(r.nombre);
    void guardarRol({ ...r, nombre: nombre.trim() });
    aviso("Nombre del rol cambiado");
  };

  return (
    <Sheet title={r.nombre} onClose={onClose} ancho={620}>
      <label className="field">
        <span className="label">Nombre del rol</span>
        <input className="input" value={nombre} disabled={r.admin} onChange={(e) => setNombre(e.target.value)} onBlur={renombrar} onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()} />
        {repetido && <span className="tiny clay">Ya hay un rol con ese nombre.</span>}
      </label>

      {r.admin ? (
        <div className="card mt16" style={{ padding: 18, background: "var(--paper)" }}>
          <div className="row" style={{ gap: 12 }}>
            <span className="rol-ico"><Icon name="gear" size={20} stroke={2} /></span>
            <div>
              <div className="bold">Acceso a todo</div>
              <div className="tiny muted">Los administradores ven y cambian todas las partes de la app, y son los únicos que manejan usuarios y permisos. Este rol no se puede cambiar.</div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="row between mt16">
            <span className="label" style={{ margin: 0 }}>Qué puede hacer</span>
            <div className="row" style={{ gap: 6 }}>
              <span className="tiny muted">Todo en:</span>
              <button className="chip sm" onClick={() => todos("no")}>No</button>
              <button className="chip sm" onClick={() => todos("ver")}>Ver</button>
              <button className="chip sm" onClick={() => todos("editar")}>Editar</button>
            </div>
          </div>
          <p className="tiny muted" style={{ margin: "4px 0 0" }}><b>No</b>: no lo ve en el menú. <b>Ver</b>: lo mira sin cambiar nada. <b>Editar</b>: puede anotar y cambiar.</p>
          {GRUPOS.map((g) => (
            <div key={g} className="perm-grupo">
              <div className="perm-titulo">{g}</div>
              {MODULOS.filter((m) => m.grupo === g).map((m) => (
                <div key={m.id} className="perm-fila">
                  <span className="bold" style={{ fontSize: 14 }}>{m.nombre}</span>
                  <div className="nivel" role="radiogroup" aria-label={m.nombre}>
                    {m.niveles.map((n) => (
                      <button key={n} role="radio" aria-checked={(r.permisos[m.id] ?? "no") === n} className={`n-${n}`} onClick={() => cambiar(m.id, n)}>
                        {m.id === "vender" && n === "editar" ? "Sí" : NIVEL[n]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </>
      )}

      <div className="perm-grupo">
        <div className="perm-titulo">Con este rol</div>
        {suyos.length ? (
          <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            {suyos.map((u) => (
              <span key={u.id} className="pill md"><span className="avatar sm ok" style={{ width: 20, height: 20, fontSize: 10 }}>{u.nombre[0]?.toUpperCase()}</span>{u.nombre}</span>
            ))}
          </div>
        ) : <p className="small muted" style={{ margin: "8px 0 0" }}>Nadie tiene este rol todavía. Asígnalo al editar un usuario.</p>}
      </div>

      <p className="tiny muted" style={{ margin: "16px 0 0" }}>Los cambios se guardan al momento.</p>
      {!r.admin && (
        <div className="borrar-rol">
          {!borrando ? (
            <button className="link-gold" style={{ color: "var(--clay)" }} onClick={() => setBorrando(true)}>
              <Icon name="trash" size={15} /> Borrar este rol
            </button>
          ) : (
            <>
              <div className="bold" style={{ fontSize: 14 }}>¿Borrar el rol «{r.nombre}»?</div>
              {suyos.length > 0 && (
                <div className="field mt8">
                  <span className="label">{suyos.length === 1 ? `${suyos[0].nombre} pasa al rol` : `Las ${suyos.length} personas con este rol pasan a`}</span>
                  <div className="roles-elegir">
                    {otros.map((x) => (
                      <button type="button" key={x.id} className="chip" aria-pressed={destino === x.id} onClick={() => setDestino(x.id)}>{x.nombre}</button>
                    ))}
                  </div>
                </div>
              )}
              <div className="row mt12" style={{ gap: 8 }}>
                <button className="btn light grow" onClick={() => setBorrando(false)}>Cancelar</button>
                <button
                  className="btn grow"
                  style={{ background: "var(--clay)" }}
                  disabled={suyos.length > 0 && !destino}
                  onClick={async () => {
                    for (const u of suyos) await guardarUsuario({ id: u.id, nombre: u.nombre, rol: destino!, activo: u.activo, email: u.email }, undefined);
                    await borrarRol(r.id);
                    aviso(`Rol «${r.nombre}» borrado`);
                    onClose();
                  }}
                >
                  Borrar rol
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
