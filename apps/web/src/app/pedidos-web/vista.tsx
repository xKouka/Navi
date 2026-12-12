"use client";
import { fmtBs, fmtNum, fmtUsd, plantillaDe, rellenar, stockDe } from "@navi/core";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { waLink } from "@/components/ui";
import { useAcceso } from "@/lib/acceso";
import { esperando, hayPedidosWeb, marcarPedido, PASANDO, type PedidoWeb, usePedidosWeb, vencido } from "@/lib/pedidosWeb";
import { useStore } from "@/lib/store";
import { plural } from "@/lib/textos";

type Vista = "esperando" | "vencidos" | "atendidos";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-VE", { hour: "numeric", minute: "2-digit" });
const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-VE", { day: "numeric", month: "short" });

function quedan(iso: string) {
  const min = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (min <= 0) return "venció";
  if (min < 60) return `quedan ${min} min`;
  return `quedan ${Math.floor(min / 60)} h`;
}

export default function PedidosWeb() {
  const router = useRouter();
  const { datos, aviso } = useStore();
  const { puede } = useAcceso();
  const { pedidos, error, recargar } = usePedidosWeb();
  const [vista, setVista] = useState<Vista>("esperando");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const puedeAtender = puede("vender", "editar") || puede("ventas", "editar");
  const stock = useMemo(() => new Map(stockDe(datos).map((s) => [s.producto.codigo, s.stock])), [datos]);

  const grupos = useMemo(() => {
    const t = pedidos ?? [];
    return {
      esperando: t.filter(esperando).sort((a, b) => a.aparta_hasta.localeCompare(b.aparta_hasta)),
      vencidos: t.filter(vencido),
      atendidos: t.filter((p) => p.estado !== "Esperando"),
    };
  }, [pedidos]);
  const lista = grupos[vista];

  if (!hayPedidosWeb()) {
    return (
      <div>
        <h1 className="h1">Pedidos web</h1>
        <div className="empty mt16">Los pedidos de la tienda web solo se ven con Supabase, no en la copia de prueba.</div>
      </div>
    );
  }

  const pasarAVenta = (p: PedidoWeb) => {
    sessionStorage.setItem(PASANDO, JSON.stringify(p));
    router.push("/vender");
  };
  const cancelar = async (p: PedidoWeb) => {
    if (!confirm(`¿Cancelar el pedido ${p.numero} de ${p.nombre}? Sus piezas vuelven a la tienda.`)) return;
    setOcupado(p.id);
    try {
      await marcarPedido(p.id, "Cancelado");
      aviso(`Pedido ${p.numero} cancelado`);
      await recargar();
    } catch {
      aviso("No se pudo cancelar. Revisa la conexión e inténtalo de nuevo.");
    } finally {
      setOcupado(null);
    }
  };

  return (
    <div>
      <h1 className="h1">Pedidos web</h1>
      <p className="sub">Llegan de la tienda en línea. Apartan las piezas 24 horas hasta que los pases a venta o los canceles.</p>
      <div className="row between mt16" style={{ flexWrap: "wrap", gap: 12 }}>
        <div className="segmented" style={{ width: 460, maxWidth: "100%" }}>
          <button type="button" aria-pressed={vista === "esperando"} onClick={() => setVista("esperando")}>
            Esperando ({grupos.esperando.length})
          </button>
          <button type="button" aria-pressed={vista === "vencidos"} onClick={() => setVista("vencidos")}>
            Vencidos ({grupos.vencidos.length})
          </button>
          <button type="button" aria-pressed={vista === "atendidos"} onClick={() => setVista("atendidos")}>
            Atendidos
          </button>
        </div>
        <button type="button" className="btn light sm" onClick={() => recargar()} title="Buscar pedidos nuevos">
          <Icon name="undo" size={16} /> Actualizar
        </button>
      </div>

      {error && <div className="empty mt16">No se pudieron cargar los pedidos. Revisa la conexión.</div>}
      {pedidos === null ? (
        <div className="empty mt16">Cargando pedidos…</div>
      ) : lista.length === 0 ? (
        <div className="empty mt16">
          {vista === "esperando" ? "No hay pedidos esperando. Cuando alguien compre en la tienda web, aparece aquí." : vista === "vencidos" ? "No hay pedidos vencidos." : "Todavía no has atendido pedidos web."}
        </div>
      ) : (
        <div className="pw-lista mt16">
          {lista.map((p) => {
            const piezas = p.items.reduce((s, i) => s + i.cantidad, 0);
            const venc = vencido(p);
            return (
              <article key={p.id} className="card pw">
                <div className="row between" style={{ gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <b className="pw-num">{p.numero}</b>{" "}
                    <span className="muted tiny">
                      {fecha(p.creado_el)} · {hora(p.creado_el)} · {plural(piezas, "pieza", "piezas")}
                    </span>
                  </div>
                  {p.estado === "Esperando" ? (
                    <span className={`pill md ${venc ? "bad" : "warn"}`}>
                      <Icon name="clock" size={12} /> {venc ? `El apartado venció a las ${hora(p.aparta_hasta)}` : `Apartado hasta ${hora(p.aparta_hasta)} · ${quedan(p.aparta_hasta)}`}
                    </span>
                  ) : (
                    <span className={`pill md ${p.estado === "Confirmado" ? "ok" : "line"}`}>
                      {p.estado === "Confirmado" ? "Pasado a venta" : "Cancelado"}
                      {p.atendido_el ? ` · ${fecha(p.atendido_el)}` : ""}
                    </span>
                  )}
                </div>
                <div className="pw-datos">
                  <div>
                    <span className="tiny muted">Cliente</span>
                    <b>{p.nombre}</b>
                    <span>{p.whatsapp}</span>
                    <span className="tiny muted">{p.correo}</span>
                  </div>
                  <div>
                    <span className="tiny muted">Entrega</span>
                    <b>{p.entrega === "Margarita" ? `Margarita${p.zona ? ` · ${p.zona}` : ""}` : "Envío nacional"}</b>
                    <span>{p.direccion || "—"}</span>
                  </div>
                  <div>
                    <span className="tiny muted">Pago</span>
                    <b>{p.metodo}</b>
                    {p.nota && <span className="pw-nota">«{p.nota}»</span>}
                  </div>
                </div>
                <ul className="pw-items">
                  {p.items.map((i) => {
                    const hay = stock.get(i.codigo);
                    return (
                      <li key={i.codigo}>
                        <span>
                          {i.cantidad} × {i.descripcion} <span className="muted tiny">{i.codigo}</span>
                        </span>
                        {p.estado === "Esperando" && hay !== undefined && hay < i.cantidad && (
                          <span className="pill sm bad">{hay <= 0 ? "Ya no hay" : `Solo quedan ${hay}`}</span>
                        )}
                        <span className="num">{fmtUsd(i.precio * i.cantidad)}</span>
                      </li>
                    );
                  })}
                </ul>
                <div className="row between" style={{ gap: 12, flexWrap: "wrap" }}>
                  <div>
                    Total <b className="num">{fmtUsd(p.total)}</b>{" "}
                    <span className="muted tiny">
                      · {fmtBs(p.total_bs)} a {fmtNum(p.tasa)}
                    </span>
                  </div>
                  <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <a className="btn light sm" href={waLink(p.whatsapp, rellenar(plantillaDe(datos.ajustes, "pedidoWeb"), { nombre: p.nombre.split(" ")[0], numero: p.numero, total: `${fmtUsd(p.total)} (${fmtBs(p.total_bs)})` }))} target="_blank" rel="noopener noreferrer">
                      <Icon name="chat" size={16} /> Escribirle
                    </a>
                    {p.estado === "Esperando" && puedeAtender && (
                      <>
                        <button type="button" className="btn light sm" disabled={ocupado === p.id} onClick={() => cancelar(p)}>
                          <Icon name="xc" size={16} /> Cancelar
                        </button>
                        <button type="button" className="btn sm" disabled={ocupado === p.id} onClick={() => pasarAVenta(p)}>
                          <Icon name="check" size={16} /> Pasar a venta
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
