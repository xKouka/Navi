"use client";
import { pinValido, type Usuario } from "@navi/core";
import { useEffect, useState } from "react";
import { useAcceso } from "@/lib/acceso";
import { Icon } from "./Icon";

/** Primera vez: se crea la cuenta del administrador. */
export function PrimerUso() {
  const { crearAdmin, modo, correo } = useAcceso();
  if (modo === "google") return <PrimerUsoGoogle correo={correo} crear={crearAdmin} />;
  return <PrimerUsoPin crear={crearAdmin} />;
}

function PrimerUsoGoogle({ correo, crear }: { correo: string | null; crear: (nombre: string) => Promise<void> }) {
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="acceso">
      <form className="acceso-card" onSubmit={async (e) => { e.preventDefault(); try { await crear(nombre); } catch (err) { setError((err as Error).message); } }}>
        <div className="wordmark" style={{ fontSize: 48 }}>Navi</div>
        <h1 className="h2 mt16">Bienvenido a Navi Caja</h1>
        <p className="small muted" style={{ margin: "6px 0 18px", lineHeight: 1.5 }}>
          Eres la primera persona en entrar, así que tu cuenta <b>{correo}</b> será la del administrador.
        </p>
        <label className="field">
          <span className="label">¿Cómo te llamas?</span>
          <input className="input" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
        </label>
        {error && <p className="tiny clay">{error}</p>}
        <button className="btn block lg mt16" disabled={!nombre.trim()}>Empezar</button>
      </form>
    </div>
  );
}

/** Con Google: la cuenta entró pero no está entre los usuarios. */
export function SinAcceso() {
  const { correo, salir } = useAcceso();
  return (
    <div className="acceso">
      <div className="acceso-card">
        <div className="wordmark" style={{ fontSize: 48 }}>Navi</div>
        <h1 className="h2 mt16">Todavía no tienes acceso</h1>
        <p className="small muted" style={{ lineHeight: 1.5 }}>
          Entraste como <b>{correo}</b>, pero ese correo no está entre los usuarios de Navi Caja.
          Pídele a un administrador que te añada con ese correo en «Usuarios y permisos».
        </p>
        <button className="btn light block mt16" onClick={salir}>Entrar con otro correo</button>
      </div>
    </div>
  );
}

function PrimerUsoPin({ crear: crearAdmin }: { crear: (nombre: string, pin: string) => Promise<void> }) {
  const [nombre, setNombre] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [enviado, setEnviado] = useState(false);
  const errorPin = pin && !pinValido(pin) ? "El PIN lleva de 4 a 6 números." : pin2 && pin !== pin2 ? "Los dos PIN no coinciden." : "";
  const listo = nombre.trim() && pinValido(pin) && pin === pin2;
  return (
    <div className="acceso">
      <form className="acceso-card" onSubmit={async (e) => { e.preventDefault(); if (!listo) return; setEnviado(true); await crearAdmin(nombre, pin); }}>
        <div className="wordmark" style={{ fontSize: 48 }}>Navi</div>
        <h1 className="h2 mt16">Bienvenido a Navi Caja</h1>
        <p className="small muted" style={{ margin: "6px 0 18px", lineHeight: 1.5 }}>
          Crea tu cuenta de administrador. Con ella podrás añadir a más personas y decidir qué puede ver o hacer cada una.
        </p>
        <label className="field">
          <span className="label">Tu nombre</span>
          <input className="input" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
        </label>
        <div className="row mt12" style={{ gap: 10 }}>
          <label className="field grow">
            <span className="label">PIN (4 a 6 números)</span>
            <input className="input num" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoComplete="new-password" />
          </label>
          <label className="field grow">
            <span className="label">Repite el PIN</span>
            <input className="input num" type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} autoComplete="new-password" />
          </label>
        </div>
        {errorPin && <p className="tiny clay" style={{ margin: "6px 0 0" }}>{errorPin}</p>}
        <button className="btn block lg mt16" disabled={!listo || enviado}>Crear cuenta y entrar</button>
      </form>
    </div>
  );
}

/** Elegir quién eres y escribir el PIN. */
export function Entrar() {
  const { usuarios, roles, entrar, bloqueadoHasta } = useAcceso();
  const activos = usuarios.filter((u) => u.activo);
  const [sel, setSel] = useState<Usuario | null>(activos.length === 1 ? activos[0] : null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [ahora, setAhora] = useState(0);
  const bloqueado = bloqueadoHasta > ahora;

  useEffect(() => {
    if (!bloqueadoHasta) return;
    const t = setInterval(() => setAhora(Date.now()), 500);
    return () => clearInterval(t);
  }, [bloqueadoHasta]);

  async function probar(p: string) {
    if (!sel) return;
    const r = await entrar(sel.id, p);
    if (r === "ok") return;
    setPin("");
    setAhora(Date.now());
    setError(r === "bloqueado" ? "Demasiados intentos. Espera unos segundos." : "Ese PIN no es. Prueba otra vez.");
  }
  const tecla = (d: string) => {
    if (bloqueado || !sel) return;
    setError("");
    const p = (pin + d).slice(0, 6);
    setPin(p);
  };

  useEffect(() => {
    if (!sel) return;
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) tecla(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter" && pinValido(pin)) probar(pin);
      else if (e.key === "Escape" && activos.length > 1) { setSel(null); setPin(""); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return (
    <div className="acceso">
      <div className="acceso-card">
        <div className="wordmark" style={{ fontSize: 48 }}>Navi</div>
        {!sel ? (
          <>
            <h1 className="h2 mt16">¿Quién eres?</h1>
            <div className="quien mt16">
              {activos.map((u) => (
                <button key={u.id} className="quien-btn" onClick={() => { setSel(u); setPin(""); setError(""); }}>
                  <span className="avatar lg ok">{u.nombre[0]?.toUpperCase()}</span>
                  <span className="bold">{u.nombre}</span>
                  <span className="tiny muted">{roles.find((r) => r.id === u.rol)?.nombre ?? "Sin rol"}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="row mt16" style={{ gap: 12, justifyContent: "center" }}>
              <span className="avatar ok">{sel.nombre[0]?.toUpperCase()}</span>
              <div style={{ textAlign: "left" }}>
                <div className="bold">Hola, {sel.nombre}</div>
                <div className="tiny muted">Escribe tu PIN</div>
              </div>
            </div>
            <div className="pin-dots mt16" aria-label={`${pin.length} números escritos`}>
              {Array.from({ length: Math.max(4, pin.length) }, (_, i) => <span key={i} className={i < pin.length ? "on" : ""} />)}
            </div>
            <p className={`tiny ${error ? "clay" : "muted"}`} style={{ minHeight: 16, margin: "8px 0 0" }}>{error || " "}</p>
            <div className="pinpad mt8">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => <button key={d} onClick={() => tecla(d)} disabled={bloqueado}>{d}</button>)}
              <button onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Borrar" title="Borrar"><Icon name="left" size={20} stroke={2.2} /></button>
              <button onClick={() => tecla("0")} disabled={bloqueado}>0</button>
              <button className="ok" onClick={() => probar(pin)} disabled={!pinValido(pin) || bloqueado} aria-label="Entrar" title="Entrar"><Icon name="check" size={22} stroke={2.4} /></button>
            </div>
            {activos.length > 1 && <button className="link-gold mt16" onClick={() => { setSel(null); setPin(""); setError(""); }}>No soy {sel.nombre}</button>}
          </>
        )}
      </div>
      <p className="tiny" style={{ color: "var(--on-olive)", marginTop: 16 }}>¿Olvidaste tu PIN? Pídele a un administrador que te ponga uno nuevo.</p>
    </div>
  );
}
