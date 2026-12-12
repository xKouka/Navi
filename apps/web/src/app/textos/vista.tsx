"use client";
import { camposDesconocidos, defTexto, ejemploTexto, plantillaDe, TEXTOS_WA, type ClaveTexto } from "@navi/core";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useAcceso } from "@/lib/acceso";
import { useStore } from "@/lib/store";

const QUIEN = { navi: "Navi → cliente", cliente: "Cliente → Navi", proveedor: "Navi → proveedor" } as const;

export default function TextosWhatsApp() {
  const { datos, guardarAjustes, aviso } = useStore();
  const { puede } = useAcceso();
  const editable = puede("ajustes", "editar");
  const [clave, setClave] = useState<ClaveTexto>(TEXTOS_WA[0].clave);
  const guardados = datos.ajustes.textosWa ?? {};
  // Borradores sin guardar, por mensaje.
  const [borradores, setBorradores] = useState<Partial<Record<ClaveTexto, string>>>({});
  const [guardando, setGuardando] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  const def = defTexto(clave);
  const actual = plantillaDe(datos.ajustes, clave);
  const texto = borradores[clave] ?? actual;
  const cambiado = texto !== actual;
  const esOriginal = texto.trim() === def.original.trim();
  const raros = camposDesconocidos(clave, texto);

  const escribir = (v: string) => setBorradores((b) => ({ ...b, [clave]: v }));
  const meterCampo = (campo: string) => {
    const el = area.current;
    const token = `{${campo}}`;
    if (!el) return escribir(texto + token);
    const ini = el.selectionStart ?? texto.length;
    const fin = el.selectionEnd ?? texto.length;
    escribir(texto.slice(0, ini) + token + texto.slice(fin));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(ini + token.length, ini + token.length);
    });
  };

  async function guardar(valor: string) {
    setGuardando(true);
    try {
      const nuevos = { ...guardados };
      if (valor.trim() === def.original.trim() || !valor.trim()) delete nuevos[clave];
      else nuevos[clave] = valor.replace(/\r/g, "");
      await guardarAjustes({ textosWa: nuevos });
      setBorradores((b) => {
        const r = { ...b };
        delete r[clave];
        return r;
      });
      aviso(`Texto guardado: ${def.titulo}`);
    } catch {
      aviso("No se pudo guardar el texto. Revisa la conexión e inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div>
      <h1 className="h1">Textos de WhatsApp</h1>
      <p className="sub">Cambia lo que dicen los mensajes. Lo que va entre llaves, como {"{cliente}"}, la app lo llena sola.</p>

      <div className="tw mt16">
        <nav className="tw-lista" aria-label="Mensajes">
          {TEXTOS_WA.map((t) => {
            const propio = !!guardados[t.clave]?.trim();
            const pendiente = borradores[t.clave] !== undefined && borradores[t.clave] !== plantillaDe(datos.ajustes, t.clave);
            return (
              <button key={t.clave} type="button" className="tw-item" aria-current={t.clave === clave} onClick={() => setClave(t.clave)}>
                <span className="tw-item-titulo">{t.titulo}</span>
                <span className="tw-item-de">{QUIEN[t.de]}</span>
                {pendiente ? <span className="pill sm warn">Sin guardar</span> : propio ? <span className="pill sm ok">Cambiado</span> : null}
              </button>
            );
          })}
        </nav>

        <section className="card tw-editor" aria-label={def.titulo}>
          <div className="row between" style={{ gap: 12, alignItems: "flex-start" }}>
            <div>
              <h2 className="h2">{def.titulo}</h2>
              <p className="small muted" style={{ margin: "4px 0 0" }}>{def.cuando}</p>
            </div>
            <span className="pill line md">{QUIEN[def.de]}</span>
          </div>

          <label className="field mt16">
            <span className="tiny muted">El mensaje</span>
            <textarea
              ref={area}
              className="input tw-texto"
              value={texto}
              onChange={(e) => escribir(e.target.value)}
              readOnly={!editable}
              rows={Math.min(16, Math.max(5, texto.split("\n").length + 1))}
              maxLength={2000}
              spellCheck
            />
          </label>

          {editable && (
            <div className="mt12">
              <span className="tiny muted">Toca un campo para ponerlo donde está el cursor:</span>
              <div className="tw-campos mt8">
                {def.campos.map((c) => (
                  <button key={c.clave} type="button" className="tw-campo" onClick={() => meterCampo(c.clave)} title={c.que}>
                    <code>{`{${c.clave}}`}</code>
                    <span>{c.que}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {raros.length > 0 && (
            <p className="tw-alerta mt12">
              <Icon name="alert" size={16} /> {raros.map((r) => `{${r}}`).join(", ")} no {raros.length === 1 ? "es un campo" : "son campos"} de este mensaje y se enviará{raros.length === 1 ? "" : "n"} tal cual.
            </p>
          )}

          {editable && (
            <div className="row mt16" style={{ gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn" disabled={!cambiado || guardando || !texto.trim()} onClick={() => guardar(texto)}>
                <Icon name="check" size={16} /> Guardar
              </button>
              {cambiado && (
                <button type="button" className="btn light" disabled={guardando} onClick={() => escribir(actual)}>
                  Deshacer
                </button>
              )}
              {!esOriginal && (
                <button type="button" className="btn light" disabled={guardando} onClick={() => escribir(def.original)} title="Pone otra vez el texto que traía la app">
                  <Icon name="undo" size={16} /> Volver al original
                </button>
              )}
            </div>
          )}
          {!editable && <p className="tiny muted mt12">Solo quien puede cambiar los ajustes puede editar estos textos.</p>}
        </section>

        <aside className="tw-vista" aria-label="Vista previa">
          <span className="tiny muted">Así se verá (con datos de ejemplo)</span>
          <div className="tw-chat mt8">
            <div className="tw-burbuja">{ejemploTexto(clave, texto) || "El mensaje está vacío."}</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
