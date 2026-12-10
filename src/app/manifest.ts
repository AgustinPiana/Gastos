import type { MetadataRoute } from "next";

/** Para instalarla en el celular como app (pantalla de inicio). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Linguini",
    short_name: "Linguini",
    description: "Gastos personales y compartidos",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0b0e14",
    theme_color: "#0b0e14",
    lang: "es-AR",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
