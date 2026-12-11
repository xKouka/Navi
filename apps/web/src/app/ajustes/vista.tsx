"use client";
import { empaque, fmtUsd, type Ajustes, parseMonto } from "@navi/core";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { TopBar } from "@/components/TopBar";
import { Sheet } from "@/components/ui";
import { borrarLocal } from "@/lib/repo";
import { useStore } from "@/lib/store";

export default function AjustesPage() {
  const { datos, hoy, guardarAjustes, aviso, modo } = useStore();
  const [a, setA] = useState<Ajustes>(datos.ajustes);
  const [reset, setReset] = useState(false);
  const set = (k: keyof Ajustes, pct = false) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const n = parseMonto(e.target.value);
    setA((x) => ({ ...x, [k]: isFinite(n) ? (pct ? n / 100 : n) : 0 }));
  };
  const reparto = Math.round((a.crec + a.sueldo + a.colchon) * 100);
  const prov = datos.proveedores[0];
  return (
    <>
      <TopBar title="Ajustes" sub="Lo que la app usa para calcular. Cámbialo cuando cambie de verdad." />
      <div className="grid-2">
        <form className="card stack" style={{ padding: 24 }} onSubmit={async (e) => {
          e.preventDefault();
          if (reparto !== 100) return;
          const cambioTasa = a.tasaHoy !== datos.ajustes.tasaHoy;
          await guardarAjustes(cambioTasa ? { ...a, tasaFuente: "manual", tasaFecha: hoy } : a);
          aviso("Ajustes guardados");
        }}>
          <h2 className="h2">Dinero</h2>
          <label className="field"><span className="label">Tasa BCV de hoy (Bs por $). Se trae sola del BCV; cámbiala solo si hace falta.</span><input className="input num" inputMode="decimal" defaultValue={a.tasaHoy} onChange={set("tasaHoy")} /></label>
          <div>
            <div className="label">Reparto de la ganancia</div>
            <div className="row mt8">
              <label className="field grow"><span className="tiny muted">Crecimiento %</span><input className="input num" inputMode="numeric" defaultValue={Math.round(a.crec * 100)} onChange={set("crec", true)} /></label>
              <label className="field grow"><span className="tiny muted">Sueldo %</span><input className="input num" inputMode="numeric" defaultValue={Math.round(a.sueldo * 100)} onChange={set("sueldo", true)} /></label>
              <label className="field grow"><span className="tiny muted">Colchón %</span><input className="input num" inputMode="numeric" defaultValue={Math.round(a.colchon * 100)} onChange={set("colchon", true)} /></label>
            </div>
            <p className={`small ${reparto === 100 ? "muted" : "clay"}`} style={{ marginBottom: 0 }}>Suma {reparto}%{reparto === 100 ? "." : ". Tiene que dar 100%."}</p>
          </div>
          <label className="field"><span className="label">Personas que cobran sueldo</span><input className="input num" inputMode="numeric" defaultValue={a.personas} onChange={set("personas")} /></label>
          <h2 className="h2 mt8">Piezas</h2>
          <label className="field"><span className="label">Avisar «Reponer» con esta cantidad o menos</span><input className="input num" inputMode="numeric" defaultValue={a.stockMin} onChange={set("stockMin")} /></label>
          <div className="row">
            <label className="field grow"><span className="label">Bolsa por pieza ($)</span><input className="input num" inputMode="decimal" defaultValue={a.bolsa} onChange={set("bolsa")} /></label>
            <label className="field grow"><span className="label">Impresión por pieza ($)</span><input className="input num" inputMode="decimal" defaultValue={a.impresion} onChange={set("impresion")} /></label>
          </div>
          <p className="small muted" style={{ margin: 0 }}>Empaque por pieza: {fmtUsd(empaque(a))}. Se suma al costo de cada venta nueva.</p>
          <button className="btn block" disabled={reparto !== 100}>Guardar ajustes</button>
        </form>

        <div className="stack" style={{ alignContent: "start" }}>
          {prov && (
            <section className="card" style={{ padding: 24 }}>
              <h2 className="h2">Proveedor</h2>
              <div className="kv mt8"><span>Nombre</span><span>{prov.nombre}</span></div>
              <div className="kv"><span>WhatsApp</span><span>{prov.whatsapp}</span></div>
              <div className="kv"><span>Días de entrega</span><span>{prov.diasEntrega}</span></div>
              <div className="kv"><span>Pedido mínimo</span><span>{fmtUsd(prov.pedidoMin)}</span></div>
              <div className="kv"><span>Ciudad</span><span>{prov.ciudad}</span></div>
            </section>
          )}
          <section className="card" style={{ padding: 24 }}>
            <h2 className="h2">Dónde se guardan los datos</h2>
            {modo === "local" ? (
              <>
                <p className="small muted" style={{ lineHeight: 1.6 }}>
                  Por ahora en este navegador, empezando con la copia de tu hoja del 10 de diciembre. Lo que anotes aquí no
                  se ve en otro dispositivo ni cambia la hoja. Cuando conectemos Supabase, los dos verán lo mismo.
                </p>
                <button className="btn light block" onClick={() => setReset(true)}><Icon name="swap" size={18} stroke={2} />Volver a la copia de la hoja</button>
              </>
            ) : (
              <p className="small muted">En Supabase. Los dos ven los mismos datos.</p>
            )}
          </section>
        </div>
      </div>
      {reset && (
        <Sheet title="¿Volver a la copia de la hoja?" onClose={() => setReset(false)}>
          <p style={{ marginTop: 0 }}>Se borra todo lo que anotaste en la app en este navegador y vuelven los datos de la hoja del 10 de diciembre.</p>
          <p className="small muted">No se puede deshacer. La hoja de Google no cambia.</p>
          <div className="row mt16">
            <button className="btn light grow" onClick={() => setReset(false)}>Cancelar</button>
            <button className="btn grow" style={{ background: "var(--clay)" }} onClick={() => { borrarLocal(); window.location.replace("/"); }}>Borrar y volver</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
