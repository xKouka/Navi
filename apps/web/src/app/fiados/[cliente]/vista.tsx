"use client";
import { useParams } from "next/navigation";
import { FiadosView } from "@/components/Fiados";

export default function Page() {
  const { cliente } = useParams<{ cliente: string }>();
  return <FiadosView cliente={decodeURIComponent(cliente)} />;
}
