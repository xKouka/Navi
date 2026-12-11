import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Navi Caja",
    short_name: "Navi",
    description: "Inventario, ventas, fiados y cierre semanal de Navi.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F4ED",
    theme_color: "#404235",
    lang: "es",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
