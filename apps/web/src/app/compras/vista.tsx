"use client";
import { fmtBs, fmtCorta, fmtDiaMes, fmtUsd, nombreProducto, pedidosDe, sum, type ResumenPedido } from "@navi/core";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { TopBar } from "@/components/TopBar";
import { Photo } from "@/components/ui";
import { useStore } from "@/lib/store";
import { usePermiso } from "@/lib/acceso";
import { plural } from "@/lib/textos";

export default function Compras() {
  const { datos, hoy, recibirPedido, aviso } = useStore();
  const puedeEditar = usePermiso("compras").editar;
  const router = useRouter();
  const sp = useSearchParams();
  const pedidos = useMemo(() => pedidosDe(datos), [datos]);
  const [abierto, setAbierto] = useState<string | null>(sp.get("p") ?? pedidos[0]?.pedido.id ?? null);
  const sel = pedidos.find((r) => r.pedido.id === abierto) ?? pedidos[0];
  const enCamino = pedidos.filter((r) => !r.pedido.recibidoEl);
  const mes = hoy.slice(0, 7);
  const esteMes = pedidos.filter((r) => r.pedido.fecha.startsWith(mes));

  return (
    <>
      <TopBar title="Compras" sub="Pedidos al proveedor. Cada pedido junta muchas piezas y suma al stock cuando llega.">
        {puedeEditar && <Link href="/compras/nuevo" className="btn sm" style={{ marginTop: 2 }}><Icon name="plus" size={16} stroke={2.4} />Nuevo pedido</Link>}
      </TopBar>

      <div className="grid-4">
        <div className="card kpi" style={enCamino.length ? { background: "var(--gold-t)", borderColor: "var(--gold-t)" } : undefined}>
          <div className="k-head"><Icon name="truck" size={18} stroke={2} />En camino</div>
          <div className="k-val num">{plural(sum(enCamino, (r) => r.piezas), "pieza", "piezas")}</div>
          <div className="k-sub">{enCamino.length ? `${plural(enCamino.length, "pedido", "pedidos")} por llegar` : "No esperas nada ahora"}</div>
        </div>
        <div className="card kpi">
          <div className="k-head"><Icon name="receipt" size={18} stroke={2} />Comprado este mes</div>
          <div className="k-val num">{fmtUsd(sum(esteMes, (r) => r.total + r.envio))}</div>
          <div className="k-sub">{plural(esteMes.length, "pedido", "pedidos")}</div>
        </div>
        <div className="card kpi">
          <div className="k-head"><Icon name="package" size={18} stroke={2} />Último pedido</div>
          <div className="k-val num">{pedidos[0] ? fmtCorta(pedidos.map((r) => r.pedido.fecha).sort().at(-1)!) : "—"}</div>
          <div className="k-sub">{pedidos.length ? plural(pedidos.length, "pedido en total", "pedidos en total") : "Todavía no hay pedidos"}</div>
        </div>
        <Link href={puedeEditar ? "/compras/nuevo?reponer=1" : "#"} className="pedido" aria-disabled={!puedeEditar} style={puedeEditar ? undefined : { pointerEvents: "none", opacity: 0.55 }}>
          <Icon name="truck" size={26} stroke={2} className="gold-d" />
          <span className="go"><Icon name="right" size={22} stroke={2.2} /></span>
          <div className="bold" style={{ fontSize: 15, marginTop: 14 }}>Armar pedido con lo que falta</div>
          <div className="small" style={{ color: "var(--on-olive)", marginTop: 4 }}>Empieza con las piezas agotadas y por reponer</div>
        </Link>
      </div>

      {pedidos.length === 0 ? (
        <div className="card empty mt16">Todavía no hay pedidos. Toca «Nuevo pedido» para anotar el primero.</div>
      ) : (
        <div className="fiados mt16">
          <section className="card" style={{ padding: 20 }}>
            <h2 className="h2" style={{ padding: "0 4px" }}>Pedidos</h2>
            <div className="mt12">
              {pedidos.map((r) => (
                <button key={r.pedido.id} className={`ped-row${sel?.pedido.id === r.pedido.id ? " on" : ""}`} onClick={() => setAbierto(r.pedido.id)}>
                  <span className="ped-ico"><Icon name={r.pedido.recibidoEl ? "package" : "truck"} size={20} stroke={2} /></span>
                  <span className="grow">
                    <span className="bold" style={{ fontSize: 14, display: "block" }}>{fmtCorta(r.pedido.fecha)} · {r.pedido.proveedor.replace(/, C\. A\.$/, "")}</span>
                    <span className="tiny muted">{plural(r.modelos, "modelo", "modelos")} · {plural(r.piezas, "pieza", "piezas")}</span>
                  </span>
                  <Estado r={r} />
                  <span className="num bold" style={{ fontSize: 15, minWidth: 72, textAlign: "right" }}>{fmtUsd(r.total + r.envio)}</span>
                  <Icon name="right" size={18} />
                </button>
              ))}
            </div>
          </section>

          {sel && (
            <section className="card" style={{ padding: 24 }}>
              <div className="row between" style={{ alignItems: "flex-start" }}>
                <div>
                  <h2 className="h2">Pedido del {fmtCorta(sel.pedido.fecha)}</h2>
                  <p className="small muted" style={{ margin: "4px 0 0" }}>{sel.pedido.proveedor} · pagado en {sel.pedido.pagadoEn}{sel.pedido.tasa ? ` a ${sel.pedido.tasa}` : ""}</p>
                </div>
                <Estado r={sel} />
              </div>
              <div className="total-box mt16">
                <div>
                  <div className="lbl">Total</div>
                  <div className="usd num">{fmtUsd(sel.total + sel.envio)}</div>
                  {sel.envio > 0 && <div className="rate" style={{ textAlign: "left" }}>{fmtUsd(sel.total)} + {fmtUsd(sel.envio)} de envío</div>}
                </div>
                {sel.totalBs != null && <div><div className="bs num">{fmtBs(sel.totalBs)}</div><div className="rate">{plural(sel.piezas, "pieza", "piezas")}</div></div>}
              </div>
              <div className="row mt12" style={{ gap: 8 }}>
                {puedeEditar && !sel.pedido.recibidoEl && (
                  <button className="btn sm gold grow" onClick={async () => { await recibirPedido(sel.pedido.id, hoy); aviso("Pedido recibido. El stock ya se actualizó."); }}>
                    <Icon name="check" size={16} stroke={2.4} />Ya llegó
                  </button>
                )}
                {puedeEditar && <button className="btn sm light grow" onClick={() => router.push(`/compras/${encodeURIComponent(sel.pedido.id)}`)}>Ver y editar</button>}
              </div>
              <div className="ped-lineas mt16">
                {sel.lineas.map((c) => {
                  const p = datos.productos.find((x) => x.codigo === c.codigo);
                  return (
                    <div key={c.id} className="row" style={{ padding: "8px 0", gap: 10 }}>
                      {p && <Photo p={p} size={36} radius={8} />}
                      <span className="grow">
                        <span className="bold" style={{ fontSize: 13, display: "block" }}>{p ? nombreProducto(p) : c.codigo}</span>
                        <span className="tiny muted">{c.cantidad} × {fmtUsd(c.costo)}</span>
                      </span>
                      <span className="num bold" style={{ fontSize: 13 }}>{fmtUsd(c.cantidad * c.costo)}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}

function Estado({ r }: { r: ResumenPedido }) {
  return r.pedido.recibidoEl ? (
    <span className="pill md ok"><Icon name="okc" size={12} stroke={2.2} />Llegó {fmtDiaMes(r.pedido.recibidoEl)}</span>
  ) : (
    <span className="pill md warn"><Icon name="truck" size={12} stroke={2.2} />En camino</span>
  );
}
