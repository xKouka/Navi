"use client";
import { useParams } from "next/navigation";
import { PedidoEditor } from "@/components/PedidoEditor";

export default function EditarPedido() {
  const { id } = useParams<{ id: string }>();
  return <PedidoEditor key={id} id={decodeURIComponent(id)} />;
}
