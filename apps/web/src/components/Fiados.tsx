"use client";
import {
  METODOS_EN_USO, antiguedad, pideCaptura, fiadosDe, fmtBs, fmtCorta, fmtDiaMes, fmtNum, fmtUsd, monedaDe, nombreMes, nombreProducto, plantillaDe, rellenar, resumenCuenta, sum, totalVenta,
  type DeudaClienta, type Metodo, parseMonto } from "@navi/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { usePermiso } from "@/lib/acceso";
import { plural } from "@/lib/textos";
import { Icon } from "./Icon";
import { TopBar } from "./TopBar";
import { Avatar, Hace, Photo, Sheet, tonoDias, waLink } from "./ui";
import { CapturaInput, CapturaSheet } from "./Comprobante";
import { TasaCobro, useTasaCobro } from "./TasaCobro";

const COLORES = { semana: "var(--sage)", dos: "var(--gold)", vieja: "var(--clay)" } as const;
const NOMBRES = { semana: "Esta semana", dos: "1 a 2 semanas", vieja: "Más de 2 semanas" } as const;

export function FiadosView({ cliente }: { cliente: string | null }) {
  const { datos, hoy } = useStore();
  const router = useRouter();
  const [filtro, setFiltro] = useState<"todas" | "antiguas" | "abono">("todas");
  const fiados = useMemo(() => fiadosDe(datos, hoy), [datos, hoy]);
  const total = sum(fiados, (f) => f.falta);
  const tasa = datos.ajustes.tasaHoy;
  const porEdad = (["semana", "dos", "vieja"] as const).map((k) => ({ k, v: sum(fiados.filter((f) => antiguedad(f.dias) === k), (f) => f.falta) }));
  const abonado = sum(fiados, (f) => f.abonado);
  const conAbono = fiados.filter((f) => f.abonado > 0);

  const lista = filtro === "abono" ? conAbono : filtro === "antiguas" ? [...fiados].sort((a, b) => b.dias - a.dias) : fiados;
  const sel = cliente ?? lista[0]?.cliente ?? null;

  return (
    <>
      <TopBar title="Fiados" sub="Quién te debe, desde cuándo y cuánto ha abonado." />
      <section className="card fiados-resumen" style={{ padding: "20px 24px" }}>
        <div>
          <div className="label">Te deben</div>
          <div className="big num mt8">{fmtUsd(total)}</div>
          <div className="small muted mt8 num">{fmtBs(total * tasa)} a la tasa de hoy</div>
        </div>
        <div>
          <div className="segbar" style={{ height: 14 }} aria-hidden="true">
            {porEdad.filter((x) => x.v > 0).map((x) => (
              <span key={x.k} style={{ flex: x.v, background: COLORES[x.k], borderRadius: 7 }} />
            ))}
            {total === 0 && <span style={{ flex: 1, background: "var(--cream-2)" }} />}
          </div>
          <div className="legend">
            {porEdad.map((x) => (
              <div key={x.k}>
                <div className="small muted"><span className="dot" style={{ background: COLORES[x.k] }} />{NOMBRES[x.k]}</div>
                <div className="bold num" style={{ fontSize: 15, marginTop: 4, marginLeft: 13 }}>{fmtUsd(x.v)}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="vr" />
        <div>
          <div className="label">Abonos anotados</div>
          <div className="num xbold mt8" style={{ fontSize: 28 }}>{fmtUsd(abonado)}</div>
          <div className="small muted mt8">{plural(conAbono.length, "cliente", "clientes")}</div>
        </div>
      </section>

      <div className="fiados mt16">
        <section className="card" style={{ padding: 16 }}>
          <div className="chips" style={{ padding: "4px 8px 12px" }}>
            <button className="chip" aria-pressed={filtro === "todas"} onClick={() => setFiltro("todas")}>Todos {fiados.length}</button>
            <button className="chip" aria-pressed={filtro === "antiguas"} onClick={() => setFiltro("antiguas")}>Más antiguas</button>
            <button className="chip" aria-pressed={filtro === "abono"} onClick={() => setFiltro("abono")}>Con abono</button>
          </div>
          {lista.length === 0 && <div className="empty">{fiados.length ? "Ningún cliente ha abonado." : "Nadie te debe nada."}</div>}
          {lista.length > 0 && (
            <div className="cli-row" style={{ paddingTop: 0, paddingBottom: 6 }} aria-hidden="true">
              <span className="tiny muted bold" style={{ gridColumn: "1 / 3" }}>Cliente</span>
              <span className="tiny muted bold">Desde</span>
              <span className="tiny muted bold right">Le falta</span>
              <span />
            </div>
          )}
          {lista.map((f) => (
            <button key={f.cliente} className="cli-row" aria-current={f.cliente === sel} onClick={() => router.push(`/fiados/${encodeURIComponent(f.cliente)}`)}>
              <Avatar nombre={f.cliente} tono={f.abonado > 0 ? "warn" : tonoDias(f.dias)} />
              <span style={{ minWidth: 0 }}>
                <span className="bold" style={{ display: "block", fontSize: 14 }}>{f.cliente}</span>
                <span className="small muted">{f.abonado > 0 ? `Abonó ${fmtUsd(f.abonado)} de ${fmtUsd(f.total)}` : plural(f.piezas, "pieza", "piezas")}</span>
              </span>
              <span>
                <span style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}>{fmtCorta(f.desde)}</span>
                <Hace dias={f.dias} />
              </span>
              <span className="xbold num right" style={{ fontSize: 16 }}>{fmtUsd(f.falta)}</span>
              <Icon name="right" size={18} className="muted" />
            </button>
          ))}
        </section>
        {sel ? <Ficha cliente={sel} deuda={fiados.find((f) => f.cliente === sel) ?? null} /> : <section className="card empty">Elige un cliente.</section>}
      </div>
    </>
  );
}

function Ficha({ cliente, deuda }: { cliente: string; deuda: DeudaClienta | null }) {
  const { datos } = useStore();
  const puedeEditar = usePermiso("fiados").editar;
  const [abono, setAbono] = useState(false);
  const [tel, setTel] = useState(false);
  const [captura, setCaptura] = useState<{ ref: string; titulo: string } | null>(null);
  const tasa = datos.ajustes.tasaHoy;
  const compras = datos.ventas.filter((v) => v.cliente === cliente);
  const primera = compras.map((v) => v.fecha).sort()[0];
  const ficha = datos.clientes.find((c) => c.nombre === cliente);
  const pagadas = compras.filter((v) => v.estado === "Pagado").sort((a, b) => b.fecha.localeCompare(a.fecha));
  const prod = (codigo: string) => datos.productos.find((p) => p.codigo === codigo);
  const pct = deuda && deuda.total ? Math.min(100, (deuda.abonado / deuda.total) * 100) : 0;
  const msg = deuda
    ? resumenCuenta(deuda, datos.productos, tasa, datos.ajustes)
    : rellenar(plantillaDe(datos.ajustes, "saludoCliente"), { cliente });

  return (
    <section className="card" style={{ padding: 24 }} aria-label={`Ficha de ${cliente}`}>
      <div className="row">
        <Avatar nombre={cliente} tono={deuda ? (deuda.abonado > 0 ? "warn" : tonoDias(deuda.dias)) : "ok"} size="lg" />
        <div className="grow">
          <h2 className="h2" style={{ fontSize: 22 }}>{cliente}</h2>
          <p className="small muted" style={{ margin: "4px 0 0" }}>
            {primera ? `Cliente desde ${nombreMes(primera)}. ${plural(sum(compras, (v) => v.cantidad), "pieza comprada", "piezas compradas")}.` : "Sin compras todavía."}
            {" "}
            {puedeEditar ? <button className="link-gold" onClick={() => setTel(true)}>{ficha?.telefono ? ficha.telefono : "Añadir teléfono"}</button> : <span className="small muted">{ficha?.telefono ?? "Sin teléfono"}</span>}
          </p>
        </div>
        <a className="btn light sm" href={waLink(ficha?.telefono ?? null, msg)} target="_blank" rel="noreferrer">
          <Icon name="chat" size={20} stroke={2} /> Escribirle
        </a>
      </div>

      {deuda ? (
        <>
          <div className="card mt16" style={{ background: "var(--cream)", borderColor: "var(--cream)" }}>
            <div className="row between" style={{ alignItems: "flex-start" }}>
              <div>
                <div className="label">Le falta</div>
                <div className="big num mt8">{fmtUsd(deuda.falta)}</div>
              </div>
              <div className="right">
                <div className="bold num" style={{ fontSize: 15, marginTop: 22 }}>{fmtBs(deuda.falta * tasa)}</div>
                <div className="tiny muted mt8">a la tasa de hoy</div>
              </div>
            </div>
            <div className="row mt16">
              <div className="bar grow" style={{ background: "#e7e2d4" }}><span style={{ width: `${pct}%` }} /></div>
              <span className="small bold">{deuda.abonado > 0 ? `Abonó ${fmtUsd(deuda.abonado)} de ${fmtUsd(deuda.total)}` : `Total fiado ${fmtUsd(deuda.total)}`}</span>
            </div>
          </div>
          {puedeEditar && <button className="btn block mt16" onClick={() => setAbono(true)}>
            <Icon name="wallet" size={22} stroke={2} /> Registrar abono
          </button>}

          <div className="row between mt24">
            <h3 className="h3" style={{ fontSize: 14 }}>Lo que se llevó fiado</h3>
            <span className="bold num">{fmtUsd(deuda.total)}</span>
          </div>
          <div className="mt8">
            {deuda.ventas.map((v) => {
              const p = prod(v.codigo);
              return (
                <div key={v.id} className="row" style={{ padding: "7px 0" }}>
                  {p && <Photo p={p} size={40} radius={10} />}
                  <div className="grow">
                    <div className="bold" style={{ fontSize: 13 }}>{v.cantidad < 0 ? "Devolvió " : ""}{p ? nombreProducto(p) : v.codigo}{Math.abs(v.cantidad) > 1 ? ` × ${Math.abs(v.cantidad)}` : ""}</div>
                    <div className="tiny muted">{fmtCorta(v.fecha)}{v.cantidad < 0 ? " · devolución" : ""}</div>
                  </div>
                  <span className="bold num" style={{ fontSize: 13 }}>{fmtUsd(totalVenta(v))}</span>
                </div>
              );
            })}
          </div>
          {deuda.abonos.length > 0 && (
            <>
              <h3 className="h3 mt24" style={{ fontSize: 14 }}>Abonos</h3>
              {deuda.abonos.map((a) => (
                <div key={a.id} className="row" style={{ padding: "8px 0" }}>
                  <span style={{ width: 10, height: 10, borderRadius: 5, background: "var(--gold)", flex: "none" }} />
                  <span className="grow small muted">
                    {a.fecha ? fmtCorta(a.fecha) : "Sin fecha"}{a.metodo ? `, ${a.metodo}` : ""}{a.notas ? `. ${a.notas}` : ""}
                  </span>
                  {a.comprobante && (
                    <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => setCaptura({ ref: a.comprobante!, titulo: `Abono de ${cliente}${a.fecha ? `, ${fmtCorta(a.fecha)}` : ""}` })} aria-label="Ver captura del pago" title="Ver captura del pago"><Icon name="imagen" size={14} /></button>
                  )}
                  <span className="bold num" style={{ fontSize: 13 }}>{fmtUsd(a.monto)}</span>
                </div>
              ))}
            </>
          )}
        </>
      ) : (
        <div className="card mt16 row" style={{ background: "var(--sage-t)", borderColor: "var(--sage-t)" }}>
          <Icon name="okc" size={22} stroke={2} />
          <span className="bold">{cliente} no te debe nada.</span>
        </div>
      )}

      {pagadas.length > 0 && (
        <>
          <h3 className="h3 mt24" style={{ fontSize: 14 }}>Compras pagadas</h3>
          <table className="table mt8">
            <tbody>
              {pagadas.slice(0, 8).map((v) => {
                const p = prod(v.codigo);
                return (
                  <tr key={v.id}>
                    <td className="muted" style={{ width: 52 }}>{fmtDiaMes(v.fecha)}</td>
                    <td>{p ? nombreProducto(p) : v.codigo}{v.cantidad > 1 ? ` × ${v.cantidad}` : ""}</td>
                    <td className="r bold num">{fmtUsd(totalVenta(v))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pagadas.length > 8 && <Link href={`/ventas?c=${encodeURIComponent(cliente)}`} className="link-gold">Ver las {pagadas.length}</Link>}
        </>
      )}
      {abono && deuda && <AbonoSheet deuda={deuda} onClose={() => setAbono(false)} />}
      {captura && <CapturaSheet refCaptura={captura.ref} titulo={captura.titulo} onClose={() => setCaptura(null)} />}
      {tel && <TelefonoSheet cliente={cliente} onClose={() => setTel(false)} />}
    </section>
  );
}

function AbonoSheet({ deuda, onClose }: { deuda: DeudaClienta; onClose: () => void }) {
  const { datos, hoy, abonar, aviso } = useStore();
  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState<Metodo>("Pago móvil (Bs)");
  const [fecha, setFecha] = useState(hoy);
  const [notas, setNotas] = useState("");
  const [captura, setCaptura] = useState<Blob | null>(null);
  const [guardando, setGuardando] = useState(false);
  const tc = useTasaCobro();
  const enBs = monedaDe(metodo) === "Bs";
  const tasa = enBs ? tc.tasa : datos.ajustes.tasaHoy;
  const n = parseMonto(monto);
  const ok = isFinite(n) && n > 0 && n <= deuda.falta + 0.001 && !!fecha && fecha >= deuda.desde && fecha <= hoy;
  const salda = ok && n >= deuda.falta - 0.001;
  return (
    <Sheet title={`Abono de ${deuda.cliente}`} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok) return;
          setGuardando(true);
          try {
            const saldada = await abonar({ cliente: deuda.cliente, monto: n, metodo, fecha, notas, captura: pideCaptura(metodo) ? captura : null, tasa });
            aviso(saldada ? `${deuda.cliente} ya no debe nada` : `Abono de ${fmtUsd(n)} anotado`);
            onClose();
          } catch {
            aviso("No se pudo guardar el abono. Revisa la conexión e inténtalo de nuevo.");
          } finally {
            setGuardando(false);
          }
        }}
      >
        <div className="small muted">Le falta <b className="num" style={{ color: "var(--olive)" }}>{fmtUsd(deuda.falta)}</b> ({fmtBs(deuda.falta * tasa)}).</div>
        <label className="field">
          <span className="label">Cuánto abonó, en dólares</span>
          <div className="input-wrap">
            <input className="input" inputMode="decimal" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0.00" style={{ paddingLeft: 14, fontSize: 20 }} />
            <span className="suffix">$</span>
          </div>
        </label>
        <div className="row">
          <button type="button" className="chip sm" onClick={() => setMonto(String(deuda.falta))}>Todo, {fmtUsd(deuda.falta)}</button>
          {deuda.falta >= 4 && <button type="button" className="chip sm" onClick={() => setMonto(String(Math.round(deuda.falta * 50) / 100))}>La mitad</button>}
          {ok && enBs && tasa > 0 && <span className="small muted grow right num">{fmtBs(n * tasa)} a {fmtNum(tasa)}</span>}
        </div>
        <div>
          <div className="label" style={{ marginBottom: 6 }}>Cómo pagó</div>
          <div className="metodos">
            {METODOS_EN_USO.map((m) => (
              <button type="button" key={m} className="metodo" aria-pressed={metodo === m} onClick={() => setMetodo(m)}>{m.replace(/ \(.*\)/, "")} <small>{m.match(/\((.*)\)/)?.[1]}</small></button>
            ))}
          </div>
          {enBs && <div className="mt8"><TasaCobro t={tc} /></div>}
          {pideCaptura(metodo) && <div className="mt8"><CapturaInput value={captura} onChange={setCaptura} /></div>}
        </div>
        <div className="row">
          <label className="field grow">
            <span className="label">Fecha</span>
            <input className="input" type="date" value={fecha} min={deuda.desde} max={hoy} onChange={(e) => setFecha(e.target.value)} />
          </label>
          <label className="field grow">
            <span className="label">Notas</span>
            <input className="input" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Opcional" />
          </label>
        </div>
        {salda && <div className="banner-demo" style={{ margin: 0 }}><Icon name="okc" size={18} stroke={2} />Con este abono salda la deuda. Sus {plural(deuda.ventas.length, "venta pasa", "ventas pasan")} a Pagado y entran en el cierre de esta semana.</div>}
        {n > deuda.falta + 0.001 && <p className="small clay" style={{ margin: 0 }}>Es más de lo que debe.</p>}
        <button className="btn block lg" disabled={!ok || guardando}>{salda ? "Saldar deuda" : "Guardar abono"}</button>
      </form>
    </Sheet>
  );
}

function TelefonoSheet({ cliente, onClose }: { cliente: string; onClose: () => void }) {
  const { datos, guardarCliente, aviso } = useStore();
  const [t, setT] = useState(datos.clientes.find((c) => c.nombre === cliente)?.telefono ?? "");
  return (
    <Sheet title={`Teléfono de ${cliente}`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await guardarCliente({ nombre: cliente, telefono: t.trim() || null });
          aviso("Teléfono guardado");
          onClose();
        }}
      >
        <label className="field">
          <span className="label">WhatsApp</span>
          <input className="input" inputMode="tel" autoFocus value={t} onChange={(e) => setT(e.target.value)} placeholder="0414 123 4567" />
        </label>
        <p className="small muted">Con el teléfono, «Escribirle» abre su chat directamente.</p>
        <button className="btn block mt16">Guardar</button>
      </form>
    </Sheet>
  );
}
