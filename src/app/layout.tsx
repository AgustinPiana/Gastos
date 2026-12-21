import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Marco, NavInferior, NavLateral } from "@/components/navegacion";
import { SinZoom } from "@/components/sin-zoom";
import { contraseniaCompartida, rolActual } from "@/lib/acceso";
import { apodoPareja, apodoTitular } from "@/lib/config";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Linguini",
  description: "Gastos personales y compartidos",
  robots: { index: false, follow: false },
  // instalada en la pantalla de inicio del iPhone: abre a pantalla completa, sin barra de Safari/Chrome
  appleWebApp: { capable: true, title: "Linguini", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0b0e14", colorScheme: "dark", viewportFit: "cover",
  // sin zoom: ni pellizcando ni al tocar un campo (en iPhone, los campos chicos hacen zoom solos)
  maximumScale: 1, userScalable: false,
};

/** La barra lateral depende de quién entró (la cookie): se arma en cada request. */
async function Lateral() {
  const rol = (await rolActual()) ?? "yo";
  return <NavLateral rol={rol} nombre={rol === "yo" ? apodoTitular() : apodoPareja()} puedeCambiar={contraseniaCompartida()} />;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <SinZoom />
        <Marco lateral={<Suspense fallback={null}><Lateral /></Suspense>} inferior={<NavInferior />}>
          {children}
        </Marco>
      </body>
    </html>
  );
}
