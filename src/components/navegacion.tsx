"use client";

import { ArrowLeftRight, HeartHandshake, LayoutGrid, Upload, Wand2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", texto: "Resumen", Icono: LayoutGrid },
  { href: "/compartido", texto: "Compartido", Icono: HeartHandshake },
  { href: "/movimientos", texto: "Movimientos", Icono: ArrowLeftRight },
  { href: "/importar", texto: "Importar", Icono: Upload },
  { href: "/reglas", texto: "Reglas", Icono: Wand2 },
];

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="grid size-8 place-items-center rounded-xl bg-marca text-base font-black text-sobre-marca">L</span>
      <span className="text-lg font-semibold tracking-tight">Linguini</span>
    </Link>
  );
}

/** Armazón de la app: barra lateral en pantallas grandes, pestañas abajo en el celular. */
export function Marco({ children }: { children: React.ReactNode }) {
  const ruta = usePathname();
  if (ruta === "/entrar") return <main className="min-h-full px-4">{children}</main>;
  const activo = (href: string) => (href === "/" ? ruta === "/" : ruta.startsWith(href));

  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-8 bg-superficie px-4 py-6 lg:flex">
        <div className="px-2"><Logo /></div>
        <nav className="flex flex-col gap-1">
          {LINKS.map(({ href, texto, Icono }) => (
            <Link
              key={href} href={href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                activo(href) ? "bg-marca/12 text-marca" : "text-tenue hover:bg-superficie-2 hover:text-tinta"
              }`}
            >
              <Icono className="size-[18px]" strokeWidth={2} />
              {texto}
            </Link>
          ))}
        </nav>
        <p className="mt-auto px-3 text-xs text-tenue">Gastos de la casa</p>
      </aside>

      <header className="sticky top-0 z-20 flex items-center bg-papel/85 px-4 py-3 backdrop-blur-md lg:hidden">
        <Logo />
      </header>

      <main className="lg:pl-60">
        <div className="mx-auto w-full min-w-0 max-w-6xl px-4 pt-2 pb-28 sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">{children}</div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 bg-superficie/95 px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        {LINKS.map(({ href, texto, Icono }) => (
          <Link key={href} href={href} className={`flex flex-col items-center gap-1 py-1 text-[11px] font-medium ${activo(href) ? "text-marca" : "text-tenue"}`}>
            <span className={`grid h-7 w-12 place-items-center rounded-full transition ${activo(href) ? "bg-marca/15" : ""}`}>
              <Icono className="size-5" strokeWidth={2} />
            </span>
            {texto}
          </Link>
        ))}
      </nav>
    </>
  );
}
