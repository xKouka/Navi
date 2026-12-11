"use client";
import { fmtCorta, fmtUsd, type Cliente, type FichaClienta } from "@navi/core";
import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { usePermiso } from "@/lib/acceso";
import { Icon } from "./Icon";
import { Sheet, waLink } from "./ui";
import { Select } from "@/components/Select";

const MESES_LARGOS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** Crear una clienta nueva o editar sus datos de contacto. */
export function ClientaSheet({ ficha, onClose }: { ficha: FichaClienta | null; onClose: () => void }) {
  const { datos, guardarCliente, aviso } = useStore();
  const soloVer = !usePermiso("clientes").editar;
  const c = ficha?.cliente;
  const [nombre, setNombre] = useState(c?.nombre ?? "");
  const [telefono, setTelefono] = useState(c?.telefono ?? "");
  const [instagram, setInstagram] = useState(c?.instagram ?? "");
  const [zona, setZona] = useState(c?.zona ?? "");
  const [mes, setMes] = useState(c?.cumple?.slice(0, 2) ?? "");
  const [dia, setDia] = useState(c?.cumple?.slice(3) ?? "");
  const [notas, setNotas] = useState(c?.notas ?? "");
  const nueva = !c;
  const repetida = nueva && datos.clientes.some((x) => x.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
  const listo = nombre.trim().length > 0 && !repetida;

  async function guardar() {
    if (!listo) return;
    const cliente: Cliente = {
      nombre: c?.nombre ?? nombre.trim(),
      telefono: telefono.trim() || null,
      instagram: instagram.trim().replace(/^@/, "") || null,
      zona: zona.trim() || null,
      cumple: mes && dia ? `${mes}-${dia.padStart(2, "0")}` : null,
      notas: notas.trim(),
    };
    await guardarCliente(cliente);
    aviso(nueva ? `Cliente anotado: ${cliente.nombre}` : "Datos guardados");
    onClose();
  }

  return (
    <Sheet title={nueva ? "Nuevo cliente" : c.nombre} onClose={onClose}>
      {ficha && ficha.compras > 0 && (
        <div className="ficha-mini">
          <div><span className="tiny muted">Ha gastado</span><b className="num">{fmtUsd(ficha.gastado)}</b></div>
          <div><span className="tiny muted">Piezas</span><b className="num">{ficha.piezas}</b></div>
          <div><span className="tiny muted">Última compra</span><b>{ficha.ultima ? fmtCorta(ficha.ultima) : "—"}</b></div>
          <div><span className="tiny muted">Debe</span><b className={`num${ficha.debe > 0 ? " clay" : ""}`}>{fmtUsd(ficha.debe)}</b></div>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); if (!soloVer) guardar(); }}>
        <fieldset disabled={soloVer} className="fieldset">
        {nueva && (
          <label className="field mt12">
            <span className="label">Nombre</span>
            <input className="input" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Como lo conoces" />
            {repetida && <span className="tiny clay">Ya tienes un cliente con ese nombre.</span>}
          </label>
        )}
        <div className="row mt12" style={{ gap: 10 }}>
          <label className="field grow">
            <span className="label">WhatsApp</span>
            <input className="input" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="0414 123 4567" />
          </label>
          <label className="field grow">
            <span className="label">Instagram</span>
            <input className="input" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@usuario" />
          </label>
        </div>
        <div className="row mt12" style={{ gap: 10 }}>
          <label className="field grow">
            <span className="label">Zona</span>
            <input className="input" value={zona} onChange={(e) => setZona(e.target.value)} placeholder="Porlamar, Pampatar…" />
          </label>
          <div className="field">
            <span className="label">Cumpleaños</span>
            <div className="row" style={{ gap: 6 }}>
              <input className="input" style={{ width: 64 }} inputMode="numeric" maxLength={2} value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, ""))} placeholder="Día" aria-label="Día del cumpleaños" />
              <Select style={{ width: 130 }} value={mes} onChange={setMes} ariaLabel="Mes del cumpleaños" placeholder="Mes" options={MESES.map((m, i) => ({ value: String(i + 1).padStart(2, "0"), label: MESES_LARGOS[i] }))} />
            </div>
          </div>
        </div>
        <label className="field mt12">
          <span className="label">Notas</span>
          <textarea className="input" rows={3} style={{ height: "auto", paddingTop: 10, resize: "vertical" }} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Gustos, talla de anillo, cómo prefiere que le entreguen…" />
        </label>
        </fieldset>
        <div className="row mt16" style={{ gap: 8 }}>
          {!nueva && telefono.trim() && (
            <a className="btn light" href={waLink(telefono, `Hola ${c.nombre}, `)} target="_blank" rel="noreferrer"><Icon name="chat" size={18} stroke={2} />WhatsApp</a>
          )}
          {!nueva && ficha && ficha.compras > 0 && (
            <Link className="btn light" href={`/fiados/${encodeURIComponent(c.nombre)}`}>Ver lo que se llevó</Link>
          )}
          {!soloVer && <button className="btn grow" disabled={!listo}>{nueva ? "Anotar cliente" : "Guardar"}</button>}
        </div>
      </form>
    </Sheet>
  );
}
