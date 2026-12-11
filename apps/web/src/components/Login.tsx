"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/repo";

/**
 * Entrar con Supabase Auth: un código de un solo uso que llega al correo
 * (no hace falta nada fuera de Supabase). Si algún día se activa Google en Supabase, el botón aparece solo.
 */
/** Supabase manda códigos de 6 dígitos (o de 8, según el ajuste «Email OTP Length»). */
const LARGO_MIN = 6;
const LARGO_MAX = 6;

export function Login() {
  const sb = supabase()!;
  const [correo, setCorreo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [estado, setEstado] = useState<"" | "enviando" | "enviado" | "verificando">("");
  const [error, setError] = useState("");
  const [conGoogle, setConGoogle] = useState(false);
  const [espera, setEspera] = useState(0);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key ?? "" } })
      .then((r) => r.json())
      .then((s: { external?: { google?: boolean } }) => setConGoogle(!!s.external?.google))
      .catch(() => undefined);
  }, []);

  // Cuenta atrás para poder pedir otro código.
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const email = correo.trim().toLowerCase();
  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const codigoListo = codigo.length >= LARGO_MIN;

  function traducir(msg: string) {
    if (/rate limit|security purposes|only request this after/i.test(msg)) return "Se pidieron muchos códigos seguidos. Espera un minuto y vuelve a intentarlo.";
    if (/expired|invalid|token/i.test(msg)) return "Ese código no sirve o ya venció. Revísalo o pide uno nuevo.";
    return msg;
  }

  async function enviar(e?: React.FormEvent) {
    e?.preventDefault();
    if (!valido) return;
    setEstado("enviando");
    setError("");
    const { error } = await sb.auth.signInWithOtp({ email });
    if (error) {
      setEstado(codigo || estado === "enviado" ? "enviado" : "");
      setError(traducir(error.message));
    } else {
      setEstado("enviado");
      setCodigo("");
      setEspera(60);
    }
  }

  async function verificar(token: string) {
    if (token.length < LARGO_MIN) return;
    setEstado("verificando");
    setError("");
    const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
    if (error) {
      setEstado("enviado");
      setError(traducir(error.message));
    }
    // Si sale bien, la sesión cambia y la app entra sola.
  }

  return (
    <div className="acceso">
      <div className="acceso-card">
        <div className="wordmark" style={{ fontSize: 48 }}>Navi</div>
        <p className="sub" style={{ margin: "6px 0 22px" }}>Inventario y caja</p>

        {estado === "enviado" || estado === "verificando" ? (
          <form onSubmit={(e) => { e.preventDefault(); verificar(codigo); }} style={{ textAlign: "left" }}>
            <h1 className="h2" style={{ textAlign: "center" }}>Escribe el código</h1>
            <p className="small muted" style={{ lineHeight: 1.5, textAlign: "center" }}>
              Te mandamos un código a <b>{email}</b>. Si no llega en un minuto, mira en «Spam» o «Promociones».
            </p>
            <input
              className="input num otp"
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="Código"
              placeholder="••••••"
              maxLength={LARGO_MAX}
              value={codigo}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, LARGO_MAX);
                setCodigo(v);
                setError("");
                if (v.length === LARGO_MAX) verificar(v);
              }}
            />
            <button className="btn block lg mt16" disabled={!codigoListo || estado === "verificando"}>
              {estado === "verificando" ? "Comprobando…" : "Entrar"}
            </button>
            {error && <p className="small clay" style={{ marginTop: 10 }}>{error}</p>}
            <div className="row between mt16">
              <button type="button" className="btn light sm" onClick={() => { setEstado(""); setCodigo(""); setError(""); }}>Usar otro correo</button>
              <button type="button" className="btn light sm" disabled={espera > 0} onClick={() => enviar()}>
                {espera > 0 ? `Pedir otro en ${espera}s` : "Mandar otro código"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={enviar} style={{ textAlign: "left" }}>
            <label className="field">
              <span className="label">Tu correo</span>
              <input className="input" type="email" autoFocus autoComplete="email" placeholder="nombre@gmail.com" value={correo} onChange={(e) => setCorreo(e.target.value)} />
            </label>
            <button className="btn block lg mt16" disabled={!valido || estado === "enviando"}>
              {estado === "enviando" ? "Enviando…" : "Mandarme el código"}
            </button>
            {error && <p className="small clay" style={{ marginTop: 10 }}>{error}</p>}
          </form>
        )}

        {conGoogle && (estado === "" || estado === "enviando") && (
          <>
            <div className="o-sep"><span>o</span></div>
            <button
              className="btn-google"
              onClick={async () => {
                const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
                if (error) setError(error.message);
              }}
            >
              <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
              </svg>
              Entrar con Google
            </button>
          </>
        )}

        <p className="tiny muted" style={{ marginTop: 18, lineHeight: 1.5 }}>Solo pueden entrar los correos que un administrador haya añadido.</p>
      </div>
    </div>
  );
}
