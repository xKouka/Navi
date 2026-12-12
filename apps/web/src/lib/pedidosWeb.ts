"use client";
// Pedidos que llegan de la tienda web (repo Navi-web). Apartan las piezas 24 horas hasta que se confirman aquí.
import type { Metodo } from "@navi/core";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./repo";

export interface ItemWeb {
  codigo: string;
  descripcion: string;
  cantidad: number;
  precio: number;
}
export interface PedidoWeb {
  id: string;
  numero: string;
  correo: string;
  nombre: string;
  whatsapp: string;
  entrega: "Margarita" | "Nacional";
  zona: string;
  direccion: string;
  metodo: "Pago Móvil" | "Transferencia" | "Binance" | "Efectivo";
  nota: string;
  items: ItemWeb[];
  total: number;
  tasa: number;
  total_bs: number;
  estado: "Esperando" | "Confirmado" | "Cancelado";
  aparta_hasta: string;
  creado_el: string;
  atendido_el: string | null;
  atendido_por: string | null;
}

export const vencido = (p: PedidoWeb) => p.estado === "Esperando" && new Date(p.aparta_hasta).getTime() <= Date.now();
export const esperando = (p: PedidoWeb) => p.estado === "Esperando" && !vencido(p);

/** Cómo pagó en la tienda → forma de pago de Navi Caja. */
export const METODO_CAJA: Record<PedidoWeb["metodo"], Metodo> = {
  "Pago Móvil": "Pago móvil (Bs)",
  Transferencia: "Transferencia (Bs)",
  Binance: "Binance (USDT)",
  Efectivo: "Efectivo ($)",
};
export const entregaCaja = (p: PedidoWeb) => (p.entrega === "Margarita" ? "Delivery" : /zoom/i.test(p.direccion) ? "Zoom" : "MRW");

// Copia de prueba (NEXT_PUBLIC_NAVI_LOCAL=1): pedidos inventados que viven en este navegador.
const LOCAL = process.env.NEXT_PUBLIC_NAVI_LOCAL === "1";
const KEY_DEMO = "navi-caja:pedidos-web-demo";
function demo(): PedidoWeb[] {
  const raw = localStorage.getItem(KEY_DEMO);
  if (raw) return JSON.parse(raw) as PedidoWeb[];
  const h = (horas: number) => new Date(Date.now() + horas * 3_600_000).toISOString();
  const base = { correo: "cliente@ejemplo.com", tasa: 939.32, atendido_el: null, atendido_por: null };
  const lista: PedidoWeb[] = [
    { ...base, id: "demo-1", numero: "NV-0003", nombre: "Ana Pérez", whatsapp: "0414-555 1234", entrega: "Margarita", zona: "Pampatar", direccion: "C.C. Sambil, entrada principal", metodo: "Pago Móvil", nota: "Es para regalo", items: [{ codigo: "NAV-COL-001", descripcion: "Luna", cantidad: 1, precio: 6 }, { codigo: "NAV-ANI-001", descripcion: "Trenzado", cantidad: 2, precio: 4 }], total: 14, total_bs: 13150.48, estado: "Esperando", aparta_hasta: h(20), creado_el: h(-4) },
    { ...base, id: "demo-2", numero: "NV-0002", nombre: "Carla Gómez", whatsapp: "0424-555 9876", entrega: "Nacional", zona: "", direccion: "MRW Valencia, agencia Av. Bolívar", metodo: "Binance", nota: "", items: [{ codigo: "NAV-COL-003", descripcion: "Trébol", cantidad: 1, precio: 7 }], total: 7, total_bs: 6575.24, estado: "Esperando", aparta_hasta: h(-2), creado_el: h(-26) },
    { ...base, id: "demo-3", numero: "NV-0001", nombre: "Laura Díaz", whatsapp: "0412-555 4567", entrega: "Margarita", zona: "Porlamar", direccion: "Av. 4 de Mayo", metodo: "Efectivo", nota: "", items: [{ codigo: "NAV-COL-002", descripcion: "Perla", cantidad: 1, precio: 6 }], total: 6, total_bs: 5635.92, estado: "Confirmado", aparta_hasta: h(-30), creado_el: h(-50), atendido_el: h(-48), atendido_por: "prueba@ejemplo.com" },
  ];
  localStorage.setItem(KEY_DEMO, JSON.stringify(lista));
  return lista;
}

/** Pedidos web recientes; se actualizan solos cada minuto y al volver a la pestaña. */
export function usePedidosWeb(activo = true) {
  const [pedidos, setPedidos] = useState<PedidoWeb[] | null>(null);
  const [error, setError] = useState(false);
  const cargar = useCallback(async () => {
    const sb = supabase();
    if (!sb) {
      setPedidos(LOCAL ? demo() : []);
      return;
    }
    const { data, error } = await sb.from("pedidos_web").select("*").order("creado_el", { ascending: false }).limit(300);
    if (error) {
      setError(true);
      return;
    }
    setError(false);
    setPedidos(data as PedidoWeb[]);
  }, []);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    const tick = () => vivo && cargar();
    tick();
    const id = setInterval(tick, 60_000);
    const alVolver = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [cargar, activo]);
  return { pedidos, error, recargar: cargar };
}

export async function marcarPedido(id: string, estado: "Confirmado" | "Cancelado") {
  const sb = supabase();
  if (!sb) {
    if (!LOCAL) throw new Error("Sin Supabase");
    const lista = demo().map((p) => (p.id === id && p.estado === "Esperando" ? { ...p, estado, atendido_el: new Date().toISOString(), atendido_por: "prueba" } : p));
    localStorage.setItem(KEY_DEMO, JSON.stringify(lista));
    return;
  }
  const { error } = await sb.from("pedidos_web").update({ estado }).eq("id", id);
  if (error) throw error;
}

/** Pedido que se está pasando a venta en Nueva venta. */
export const PASANDO = "navi-caja:pedido-web";
/** ¿Hay de dónde leer pedidos web? (Supabase, o la copia de prueba con pedidos inventados). */
export const hayPedidosWeb = () => LOCAL || !!supabase();
