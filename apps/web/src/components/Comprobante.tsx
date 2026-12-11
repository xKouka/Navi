"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/ui";
import { prepararCaptura } from "@/lib/foto";
import { useStore } from "@/lib/store";

/**
 * Casilla para la captura de un pago: tocar para elegirla, arrastrarla encima o pegarla con Ctrl+V.
 * Devuelve la imagen ya achicada; se sube al guardar la venta o el abono.
 */
export function CapturaInput({ value, onChange }: { value: Blob | null; onChange: (b: Blob | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const [error, setError] = useState("");
  const vista = useMemo(() => (value ? URL.createObjectURL(value) : null), [value]);
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista); }, [vista]);

  async function usar(f: Blob | null | undefined) {
    if (!f) return;
    setError("");
    try {
      onChange(await prepararCaptura(f));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pude leer la imagen.");
    }
  }

  // Ctrl+V con una imagen copiada la pone aquí. Pegar texto en otro campo no se ve afectado.
  useEffect(() => {
    const pegar = (e: ClipboardEvent) => {
      const img = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (!img) return;
      e.preventDefault();
      usar(img.getAsFile());
    };
    window.addEventListener("paste", pegar);
    return () => window.removeEventListener("paste", pegar);
  });

  if (value && vista) {
    return (
      <div className="captura llena">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={vista} alt="Captura del pago" />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold" style={{ fontSize: 13 }}>Captura lista</div>
          <div className="tiny muted">Se guarda junto con el pago.</div>
        </div>
        <button type="button" className="btn light sm" onClick={() => ref.current?.click()}>Cambiar</button>
        <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => onChange(null)} aria-label="Quitar captura" title="Quitar"><Icon name="trash" size={16} /></button>
        <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { usar(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        className={`captura${encima ? " encima" : ""}`}
        title="Tócala, arrástrala aquí o pégala con Ctrl+V"
        onClick={() => ref.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setEncima(true); }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => { e.preventDefault(); setEncima(false); usar(e.dataTransfer.files?.[0]); }}
      >
        <Icon name="receipt" size={18} />
        <span className="grow" style={{ textAlign: "left", fontSize: 13 }}>
          <b>Subir captura del pago</b> <span className="tiny muted">(opcional)</span>
        </span>
      </button>
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { usar(e.target.files?.[0]); e.target.value = ""; }} />
      {error && <p className="small clay" style={{ margin: "6px 0 0" }}>{error}</p>}
    </>
  );
}

/** Ventana que muestra una captura guardada. */
export function CapturaSheet({ refCaptura, titulo, onClose }: { refCaptura: string; titulo: string; onClose: () => void }) {
  const { verComprobante } = useStore();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let vivo = true;
    verComprobante(refCaptura).then((u) => vivo && setUrl(u), () => vivo && setError(true));
    return () => { vivo = false; };
  }, [refCaptura, verComprobante]);
  return (
    <Sheet title={titulo} onClose={onClose} ancho={560}>
      {error ? <div className="empty">No pude abrir la captura. Revisa la conexión e inténtalo de nuevo.</div>
        : !url ? <div className="empty">Abriendo la captura…</div>
        : (
          <div className="stack">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="Captura del pago" className="captura-grande" />
            {/* Las imágenes guardadas solo en el navegador (copia de prueba) no se pueden abrir en otra pestaña. */}
            {!url.startsWith("data:") && <a className="btn light block" href={url} target="_blank" rel="noreferrer">Abrir en otra pestaña</a>}
          </div>
        )}
    </Sheet>
  );
}
