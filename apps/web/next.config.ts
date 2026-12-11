import type { NextConfig } from "next";

// Cabeceras de seguridad: la app no se puede meter dentro de otra página (clickjacking) y solo habla con Supabase y bcv.today.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseWs = supabase.replace(/^https:/, "wss:");
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase}`.trim(),
  "font-src 'self' data:",
  `connect-src 'self' ${supabase} ${supabaseWs} https://bcv.today${dev ? " ws:" : ""}`.replace(/\s+/g, " ").trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");
const seguridad = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Una copia de prueba (modo local, sin Supabase) usa su propia carpeta para no chocar con la principal.
  distDir: process.env.NAVI_DIST || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ["@navi/core"],
  devIndicators: false,
  // La copia de la hoja (datos reales del negocio) solo entra en la copia de prueba local, nunca en la app publicada.
  ...(process.env.NEXT_PUBLIC_NAVI_LOCAL === "1" ? {} : { turbopack: { resolveAlias: { "@/data/demo.json": "./src/data/vacio.json" } } }),
  async headers() {
    return [{ source: "/:path*", headers: seguridad }];
  },
};

export default nextConfig;
