"use client";
import { addDays, fmtBs, fmtNum, fmtSemana, fmtSemanaCorta, fmtUsd, fmtUsdt, monday, r2, semanasDe, type Cierre, parseMonto } from "@navi/core";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { TopBar } from "@/components/TopBar";
import { useStore } from "@/lib/store";
import { usePermiso } from "@/lib/acceso";

const vacio = (semana: string): Cierre => ({ semana, bsAUsdt: null, tasaCambio: null, usdtRecibidos: null, bsEnBanco: null, notas: "", cerradoEl: null });
const aNum = (s: string) => (s.trim() === "" ? null : parseMonto(s));
const aTxt = (n: number | null) => (n == null ? "" : String(n));

export default function CierrePage() {
  const { datos, hoy } = useStore();
  const sp = useSearchParams();
  const router = useRouter();
  const pasada = addDays(monday(hoy), -7);
  const porDefecto = datos.cierres.some((c) => c.semana === pasada && c.cerradoEl) ? monday(hoy) : pasada;
  const semana = sp.get("s") || porDefecto;
  return <CierreSemana key={semana} semana={semana} irA={(s) => router.replace(`/cierre?s=${s}`)} />;
}

function CierreSemana({ semana, irA }: { semana: string; irA: (s: string) => void }) {
  const { datos, hoy, guardarCierre, aviso } = useStore();
  const puedeEditar = usePermiso("cierre").editar;
  const guardado = datos.cierres.find((c) => c.semana === semana) ?? vacio(semana);
  const [c, setC] = useState(guardado);
  const [txt, setTxt] = useState({ bsAUsdt: aTxt(guardado.bsAUsdt), tasaCambio: aTxt(guardado.tasaCambio), usdtRecibidos: aTxt(guardado.usdtRecibidos), bsEnBanco: aTxt(guardado.bsEnBanco) });
  const campo = (k: keyof typeof txt) => ({
    value: txt[k],
    disabled: !puedeEditar,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setTxt((t) => ({ ...t, [k]: e.target.value }));
      const n = aNum(e.target.value);
      setC((x) => ({ ...x, [k]: n != null && isFinite(n) ? n : null }));
    },
  });

  const semanas = useMemo(
    () => semanasDe({ ...datos, cierres: [...datos.cierres.filter((x) => x.semana !== semana), c] }, addDays(monday(hoy), 0)),
    [datos, c, semana, hoy],
  );
  const s = semanas.find((x) => x.semana === semana);
  const actual = semana === monday(hoy);
  const cambioHecho = !!c.bsAUsdt && !!c.usdtRecibidos;
  const cajaHecha = c.bsEnBanco != null;
  const cuadra = s?.diferencia != null && Math.abs(s.diferencia) < 1;
  const pasos = [
    { t: "Ventas de la semana", hecho: !actual },
    { t: "Cambio a USDT", hecho: cambioHecho },
    { t: "Cuadre de caja", hecho: cajaHecha },
    { t: "Reparto", hecho: !!guardado.cerradoEl },
  ];
  const actualIdx = pasos.findIndex((p) => !p.hecho);
  const anteriores = semanas.filter((x) => x.semana < semana).slice(-4).reverse();

  async function guardar() {
    await guardarCierre({ ...c, cerradoEl: hoy });
    aviso(`Semana del ${fmtSemanaCorta(semana)} cerrada`);
  }

  if (!s)
    return (
      <>
        <TopBar title="Cierre de semana" sub={fmtSemana(semana)} />
        <div className="card empty">No hay movimientos esa semana.</div>
      </>
    );

  return (
    <>
      <TopBar title="Cierre de semana" sub={fmtSemana(semana) + (actual ? ". Semana en curso." : "")}>
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          <button className="icon-btn" onClick={() => irA(addDays(semana, -7))} aria-label="Semana anterior" title="Semana anterior"><Icon name="left" size={20} /></button>
          <button className="icon-btn" onClick={() => irA(addDays(semana, 7))} disabled={actual} aria-label="Semana siguiente" title="Semana siguiente" style={actual ? { opacity: 0.4 } : undefined}><Icon name="right" size={20} /></button>
          {puedeEditar && <button className="btn sm" style={{ marginLeft: 8 }} onClick={guardar}>
            <Icon name="check" size={16} stroke={2.4} />
            {guardado.cerradoEl ? "Guardar cambios" : "Guardar cierre"}
          </button>}
        </div>
      </TopBar>

      <section className="card pasos" style={{ padding: "22px 24px" }}>
        {pasos.map((p, i) => (
          <div key={p.t} className="row" style={{ flex: i < 3 ? 1 : "none", gap: 12 }}>
            <div className={`paso${p.hecho ? " hecho" : i === actualIdx ? " actual" : ""}`}>
              <span className="c">{p.hecho ? <Icon name="check" size={18} stroke={2.6} /> : i + 1}</span>
              {p.t}
            </div>
            {i < 3 && <div className={`paso-line${p.hecho ? " hecho" : ""}`} />}
          </div>
        ))}
      </section>

      <div className="grid-cierre mt16">
        <section className="card" style={{ padding: 24 }}>
          <h2 className="h2">Lo que pasó esta semana</h2>
          <div className="mt12">
            <div className="kv"><span>Ventas cobradas</span><span className="num">{fmtUsd(s.ventasCobradas)}</span></div>
            <div className="kv"><span>Piezas vendidas</span><span className="num">{s.piezas}</span></div>
            <div className="kv"><span>Entró en Bs</span><span className="num">{fmtBs(s.entroBs)}</span></div>
            <div className="kv"><span>Entró en $ y USDT</span><span className="num">{fmtUsd(s.entroUsd + s.entroUsdt)}</span></div>
            <div className="kv"><span>Compras al proveedor</span><span className="num">{fmtUsd(s.compras)}</span></div>
            <div className="kv"><span>Gastos que cuentan</span><span className="num">{fmtUsd(s.gastosCierre)}</span></div>
            <div className="kv"><span>Costo de lo vendido</span><span className="num">{fmtUsd(s.costoVendido)}</span></div>
            {s.perdidaCambio > 0 && <div className="kv"><span>Pérdida por cambio</span><span className="num clay">{fmtUsd(s.perdidaCambio)}</span></div>}
          </div>
          <p className="tiny muted" style={{ lineHeight: 1.5, marginBottom: 0 }}>Cuentan las ventas marcadas como Pagado con fecha de cobro en esta semana. Bolsas e impresiones no, porque ya van en el costo de cada pieza.</p>
        </section>

        <section className="card" style={{ padding: 24 }}>
          <h2 className="h2">Cambio a USDT</h2>
          <p className="small muted" style={{ margin: "4px 0 12px" }}>Si esta semana pasaste Bs a USDT, anótalo.</p>
          <div className="row">
            <label className="field grow"><span className="label">Bs que pasaste</span><input className="input cream num" inputMode="decimal" placeholder="0.00" {...campo("bsAUsdt")} /></label>
            <label className="field" style={{ width: 110 }}><span className="label">Tasa BCV</span><input className="input cream num" inputMode="decimal" placeholder={fmtNum(datos.ajustes.tasaHoy)} {...campo("tasaCambio")} /></label>
          </div>
          <label className="field mt8"><span className="label">USDT que recibiste</span><input className="input cream num" inputMode="decimal" placeholder="0.00" {...campo("usdtRecibidos")} /></label>
          {cambioHecho && c.tasaCambio ? (
            <p className="small muted" style={{ marginBottom: 0 }}>
              A tasa BCV eran {fmtUsd(r2(c.bsAUsdt! / c.tasaCambio))}. Recibiste {fmtUsdt(c.usdtRecibidos!)}
              {s.perdidaCambio > 0 ? <>, se perdieron <b className="clay">{fmtUsd(s.perdidaCambio)}</b>.</> : "."}
            </p>
          ) : null}

          <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "20px 0" }} />
          <h2 className="h2">Cuadre de caja</h2>
          <div className="label mt12">Bs que deberían haber</div>
          <div className="num xbold" style={{ fontSize: 22, marginTop: 4 }}>{fmtBs(s.bsDeberia)}</div>
          <label className="field mt12">
            <span className="label">Bs que hay en el banco</span>
            <div className="input-wrap">
              <input className="input cream num" inputMode="decimal" placeholder="Míralo en el banco" style={{ paddingLeft: 14, fontSize: 18 }} {...campo("bsEnBanco")} />
              <span className="suffix">Bs</span>
            </div>
          </label>
          {cajaHecha && (
            <div className="row between mt12">
              {cuadra ? (
                <span className="pill ok"><Icon name="okc" size={16} stroke={2} />La caja cuadra</span>
              ) : (
                <span className="pill bad"><Icon name="alert" size={16} stroke={2} />{s.diferencia! > 0 ? "Sobran" : "Faltan"} {fmtBs(Math.abs(s.diferencia!))}</span>
              )}
              <span className="small muted num">Diferencia {fmtBs(s.diferencia!)}</span>
            </div>
          )}
        </section>

        <section className="card dark" style={{ padding: 24, display: "flex", flexDirection: "column" }}>
          <div className="small" style={{ color: "var(--on-olive)", fontWeight: 600 }}>Ganancia real</div>
          <div className="num xbold" style={{ fontSize: 36, marginTop: 6, color: s.ganancia < 0 ? "#f0b4aa" : undefined }}>{fmtUsd(s.ganancia)}</div>
          <div className="cuenta mt12">
            <div><span>Cobrado</span><span className="num">{fmtUsd(s.ventasCobradas)}</span></div>
            <div><span>− Costo de lo vendido</span><span className="num">{fmtUsd(s.costoVendido)}</span></div>
            <div><span>− Gastos</span><span className="num">{fmtUsd(s.gastosCierre)}</span></div>
            {s.perdidaCambio > 0 && <div><span>− Pérdida por cambio</span><span className="num">{fmtUsd(s.perdidaCambio)}</span></div>}
          </div>
          {s.ganancia > 0 ? (
            <>
              <div className="segbar mt16" style={{ height: 14 }}>
                <span style={{ flex: datos.ajustes.crec, background: "var(--gold)", borderRadius: 7 }} />
                <span style={{ flex: datos.ajustes.sueldo, background: "var(--gold-l)", borderRadius: 7 }} />
                <span style={{ flex: datos.ajustes.colchon, background: "var(--sage)", borderRadius: 7 }} />
              </div>
              {[
                ["Crecimiento", `${Math.round(datos.ajustes.crec * 100)}%`, s.crecimiento, "var(--gold)"],
                ["Sueldo, cada uno", `${Math.round(datos.ajustes.sueldo * 100)}% entre ${datos.ajustes.personas}`, s.sueldoCadaUno, "var(--gold-l)"],
                ["Colchón", `${Math.round(datos.ajustes.colchon * 100)}%`, s.colchon, "var(--sage)"],
              ].map(([t, sub, v, col]) => (
                <div key={t as string} className="row mt16" style={{ alignItems: "flex-start" }}>
                  <span style={{ width: 12, height: 12, borderRadius: 6, background: col as string, marginTop: 4, flex: "none" }} />
                  <div className="grow">
                    <div className="bold" style={{ fontSize: 14 }}>{t}</div>
                    <div className="tiny" style={{ color: "var(--on-olive)" }}>{sub}</div>
                  </div>
                  <span className="num xbold" style={{ fontSize: 16 }}>{fmtUsd(v as number)}</span>
                </div>
              ))}
            </>
          ) : (
            <p className="small mt16" style={{ color: "var(--on-olive)", lineHeight: 1.5, margin: "16px 0 0" }}>Esta semana no hay ganancia para repartir: los gastos y el costo superaron lo cobrado. El reparto 50/30/20 sale cuando la ganancia es positiva.</p>
          )}
          <div style={{ marginTop: "auto", paddingTop: 18, borderTop: "1px solid #5a5c4c" }} className="row">
            <Icon name="package" size={20} stroke={2} className="gold-d" />
            <span className="bold" style={{ fontSize: 13 }}>{fmtUsd(s.reponer)} vuelven a mercancía</span>
          </div>
        </section>
      </div>

      <section className="card mt16" style={{ padding: 24 }}>
          <div className="row between">
            <h2 className="h2">Cierres anteriores</h2>
            {guardado.cerradoEl && <span className="pill md ok"><Icon name="okc" size={12} stroke={2.2} />Esta semana se cerró el {guardado.cerradoEl.split("-").reverse().join("/")}</span>}
          </div>
          <table className="table mt12">
            <thead><tr><th>Semana</th><th className="r">Ventas</th><th className="r">Ganancia</th><th>Caja</th><th /></tr></thead>
            <tbody>
              {anteriores.map((w) => (
                <tr key={w.semana} className="clic" onClick={() => irA(w.semana)} title="Ver esta semana">
                  <td className="bold">{fmtSemanaCorta(w.semana)}</td>
                  <td className="r num">{fmtUsd(w.ventasCobradas)}</td>
                  <td className="r num">{fmtUsd(w.ganancia)}</td>
                  <td>
                    {w.diferencia == null ? (
                      <span className="pill md">Sin contar</span>
                    ) : Math.abs(w.diferencia) < 1 ? (
                      <span className="pill md ok"><Icon name="okc" size={12} stroke={2.2} />Cuadró</span>
                    ) : (
                      <span className="pill md bad">{fmtBs(w.diferencia)}</span>
                    )}
                  </td>
                  <td className="r">{w.cierre?.cerradoEl ? <span className="tiny muted">Cerrada</span> : <span className="link-gold">Cerrar</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
      </section>
    </>
  );
}
