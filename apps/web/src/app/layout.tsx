import type { Metadata, Viewport } from "next";
import { Berkshire_Swash, Montserrat } from "next/font/google";
import { Suspense } from "react";
import { Providers } from "@/components/Providers";
import "./globals.css";

const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const berkshire = Berkshire_Swash({ variable: "--font-berkshire", subsets: ["latin"], weight: "400" });

// Los datos se cargan en el navegador, así que las páginas no se prerenderizan con contenido.
export const instant = false;

export const metadata: Metadata = {
  title: "Navi Caja",
  description: "Inventario, ventas, fiados y cierre semanal de Navi.",
  appleWebApp: { capable: true, title: "Navi", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#404235",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" suppressHydrationWarning className={`${montserrat.variable} ${berkshire.variable}`}>
      <body>
        <Suspense fallback={<div className="splash"><span>Navi</span></div>}>
          <Providers>{children}</Providers>
        </Suspense>
      </body>
    </html>
  );
}
