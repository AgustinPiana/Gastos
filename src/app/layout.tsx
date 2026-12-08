import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Navegacion } from "@/components/navegacion";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Linguini",
  description: "Gastos personales y compartidos",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="mx-auto flex w-full max-w-6xl flex-wrap items-baseline gap-x-8 gap-y-2 px-6 pt-6 pb-4">
          <Link href="/" className="text-lg font-semibold tracking-tight">Linguini</Link>
          <Navegacion />
        </header>
        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-6 pb-24">{children}</main>
      </body>
    </html>
  );
}
