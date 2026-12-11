"use client";
import type { ReactNode } from "react";
import { AccesoProvider, useAcceso } from "@/lib/acceso";
import { DataProvider } from "@/lib/store";
import { Entrar, PrimerUso, SinAcceso } from "./Entrar";
import { Login } from "./Login";
import { Shell } from "./Shell";

/** Sin sesión no se ve nada: primero se crea el administrador, luego cada quien entra (con Google o con su PIN). */
function Puerta({ children }: { children: ReactNode }) {
  const { listo, hayUsuarios, usuario, modo } = useAcceso();
  if (!listo) return <div className="splash"><span>Navi</span></div>;
  if (!hayUsuarios) return <PrimerUso />;
  if (!usuario) return modo === "google" ? <SinAcceso /> : <Entrar />;
  return <Shell>{children}</Shell>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <DataProvider login={() => <Login />}>
      <AccesoProvider>
        <Puerta>{children}</Puerta>
      </AccesoProvider>
    </DataProvider>
  );
}
