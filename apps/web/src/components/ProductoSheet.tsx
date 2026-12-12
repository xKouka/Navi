"use client";
import { empaque, fmtUsd, r2, type Producto, parseMonto } from "@navi/core";
import { useRef, useState } from "react";
import { CATEGORIAS, siguienteCodigo } from "@/lib/categorias";
import { prepararFoto } from "@/lib/foto";
import { Icon } from "./Icon";
import { useStore } from "@/lib/store";
import { Photo, Sheet, Switch } from "./ui";
import { Select } from "@/components/Select";

export function ProductoSheet({ producto, onClose, onGuardado, stockInicialCero }: { producto: Producto | null; onClose: () => void; onGuardado?: (p: Producto) => void; stockInicialCero?: boolean }) {
  const { datos, guardarProducto, aviso } = useStore();
  const nuevo = !producto;
  const [p, setP] = useState<Producto>(
    producto ?? {
      codigo: siguienteCodigo("COLLAR", datos.productos.map((x) => x.codigo)),
      categoria: "COLLAR", descripcion: "", color: "Dorado", material: "Oro chino",
      proveedor: datos.proveedores[0]?.nombre ?? "", costo: 0, precio: 0, stockInicial: 0, stockMinimo: null, foto: null, activo: true,
    },
  );
  const set = <K extends keyof Producto>(k: K, v: Producto[K]) => setP((x) => ({ ...x, [k]: v }));
  const archivo = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [arrastre, setArrastre] = useState(false);
  async function cargarFoto(file: File | undefined) {
    if (!file) return;
    setSubiendo(true);
    try {
      set("foto", await prepararFoto(file));
    } catch (e) {
      aviso(e instanceof Error ? e.message : "No se pudo leer la foto.");
    } finally {
      setSubiendo(false);
    }
  }
  const num = (s: string) => parseMonto(s) || 0;
  const ganancia = r2(p.precio - p.costo - empaque(datos.ajustes));
  const ok = p.descripcion.trim() && p.precio > 0 && (!nuevo || !datos.productos.some((x) => x.codigo === p.codigo));
  return (
    <Sheet title={nuevo ? "Producto nuevo" : `Editar ${p.codigo}`} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok) return;
          const final = { ...p, descripcion: p.descripcion.trim() };
          await guardarProducto(final);
          onGuardado?.(final);
          aviso(nuevo ? "Producto añadido" : "Producto guardado");
          onClose();
        }}
      >
        <div
          className={`foto-drop${arrastre ? " on" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setArrastre(true); }}
          onDragLeave={() => setArrastre(false)}
          onDrop={(e) => { e.preventDefault(); setArrastre(false); cargarFoto(e.dataTransfer.files[0]); }}
        >
          <button type="button" className="foto-prev" onClick={() => archivo.current?.click()} aria-label={p.foto ? "Cambiar foto" : "Subir foto"} title={p.foto ? "Cambiar foto" : "Subir foto"}>
            <Photo p={p} size={104} radius={16} />
          </button>
          <div className="grow">
            <div className="bold" style={{ fontSize: 14 }}>Foto de la pieza</div>
            <p className="tiny muted" style={{ margin: "4px 0 10px", lineHeight: 1.5 }}>
              {subiendo ? "Preparando la foto…" : "Para reconocerla al vender. Arrástrala aquí o elige una del equipo. Se recorta en cuadrado."}
            </p>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn sm" onClick={() => archivo.current?.click()} disabled={subiendo}>
                <Icon name="plus" size={16} stroke={2.4} />{p.foto ? "Cambiar foto" : "Subir foto"}
              </button>
              {p.foto && <button type="button" className="btn sm light" onClick={() => set("foto", null)}>Quitar</button>}
            </div>
          </div>
          <input ref={archivo} type="file" accept="image/*" hidden onChange={(e) => { cargarFoto(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        <div className="row">
          <label className="field grow">
            <span className="label">Categoría</span>
            <Select
              value={p.categoria}
              ariaLabel="Categoría"
              onChange={(v) => {
                set("categoria", v);
                if (nuevo) set("codigo", siguienteCodigo(v, datos.productos.map((x) => x.codigo)));
              }}
              options={CATEGORIAS.map(([k, l]) => ({ value: k, label: l }))}
            />
          </label>
          <label className="field" style={{ width: 150 }}>
            <span className="label">Código</span>
            <input className="input" value={p.codigo} readOnly={!nuevo} onChange={(e) => set("codigo", e.target.value.toUpperCase())} />
          </label>
        </div>
        <label className="field">
          <span className="label">Nombre</span>
          <input className="input" autoFocus={nuevo} value={p.descripcion} onChange={(e) => set("descripcion", e.target.value)} placeholder="Margaritas" />
        </label>
        <div className="row">
          <label className="field grow"><span className="label">Color</span><input className="input" value={p.color} onChange={(e) => set("color", e.target.value)} /></label>
          <label className="field grow"><span className="label">Material</span><input className="input" value={p.material} onChange={(e) => set("material", e.target.value)} /></label>
        </div>
        <div className="row">
          <label className="field grow"><span className="label">Costo ($)</span><input className="input" inputMode="decimal" defaultValue={p.costo || ""} onChange={(e) => set("costo", num(e.target.value))} /></label>
          <label className="field grow"><span className="label">Precio ($)</span><input className="input" inputMode="decimal" defaultValue={p.precio || ""} onChange={(e) => set("precio", num(e.target.value))} /></label>
        </div>
        {p.precio > 0 && <p className="small muted" style={{ margin: 0 }}>Ganas {fmtUsd(ganancia)} por pieza, después del costo y el empaque.</p>}
        <div className="row">
          {!stockInicialCero && <label className="field grow"><span className="label">Stock inicial</span><input className="input" inputMode="numeric" defaultValue={p.stockInicial || ""} onChange={(e) => set("stockInicial", Math.round(num(e.target.value)))} /></label>}
          <label className="field grow"><span className="label">Avisar con (o menos)</span><input className="input" inputMode="numeric" placeholder={String(datos.ajustes.stockMin)} defaultValue={p.stockMinimo ?? ""} onChange={(e) => set("stockMinimo", e.target.value === "" ? null : Math.round(num(e.target.value)))} /></label>
        </div>
        <p className="tiny muted" style={{ margin: 0 }}>{stockInicialCero ? "Las piezas entran al stock con este pedido cuando llegue." : "Las piezas que compres después se anotan en Compras y se suman solas."}</p>
        <div className="row between">
          <span style={{ fontSize: 14, fontWeight: 500 }}>Mostrar en el catálogo de venta</span>
          <Switch on={p.activo} onChange={(v) => set("activo", v)} label="Mostrar en el catálogo" />
        </div>
        <button className="btn block lg" disabled={!ok}>{nuevo ? "Añadir producto" : "Guardar cambios"}</button>
      </form>
    </Sheet>
  );
}
