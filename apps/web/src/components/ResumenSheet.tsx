"use client";
import { fiadosDe, resumenCompra, type Venta } from "@navi/core";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { Icon } from "./Icon";
import { Sheet, waLink } from "./ui";

/** Resumen de una compra o un cambio, listo para mandarlo por WhatsApp. Lo envía la persona desde su WhatsApp. */
export function ResumenSheet({ filas, titulo, onClose }: { filas: Venta[]; titulo?: string; onClose: () => void }) {
  const { datos, hoy, guardarCliente, aviso } = useStore();
  const nombre = filas[0]?.cliente.trim() ?? "";
  const ficha = datos.clientes.find((c) => c.nombre.trim().toLowerCase() === nombre.toLowerCase());
  const [tel, setTel] = useState(ficha?.telefono ?? "");
  const falta = fiadosDe(datos, hoy).find((d) => d.cliente.toLowerCase() === nombre.toLowerCase())?.falta;
  const texto = resumenCompra(filas, datos.productos, { tasa: datos.ajustes.tasaHoy, falta, ajustes: datos.ajustes });
  const telNuevo = tel.trim() && tel.trim() !== (ficha?.telefono ?? "");

  async function abrir() {
    if (telNuevo) await guardarCliente({ ...(ficha ?? { nombre }), nombre: ficha?.nombre ?? nombre, telefono: tel.trim() });
  }

  return (
    <Sheet title={titulo ?? `Resumen para ${nombre}`} onClose={onClose} ancho={520}>
      <div className="resumen-msg">{texto}</div>
      <label className="field mt16">
        <span className="label">WhatsApp de {nombre}</span>
        <input className="input num" inputMode="tel" placeholder="0412 123 4567" value={tel} onChange={(e) => setTel(e.target.value)} />
        <span className="tiny muted">{ficha?.telefono ? "Lo tomé de su ficha." : "Si lo escribes, queda guardado en su ficha. Sin número, WhatsApp te deja elegir el contacto."}</span>
      </label>
      <div className="row mt16">
        <button
          type="button"
          className="btn light grow"
          onClick={async () => {
            await navigator.clipboard.writeText(texto);
            aviso("Resumen copiado");
          }}
        >
          <Icon name="copy" size={18} stroke={2} /> Copiar
        </button>
        <a className="btn grow" href={waLink(tel.trim() || null, texto)} target="_blank" rel="noreferrer" onClick={abrir}>
          <Icon name="chat" size={18} stroke={2} /> Abrir en WhatsApp
        </a>
      </div>
      <p className="tiny muted" style={{ textAlign: "center", marginTop: 10 }}>Se abre tu WhatsApp con el mensaje escrito. Tú decides si lo envías.</p>
    </Sheet>
  );
}
