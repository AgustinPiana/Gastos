"use client";

import { HeartHandshake, LayoutGrid, LogOut, Menu, Plus, Sparkles, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { salir } from "@/app/entrar/acciones";
import { sigueIngresos } from "@/lib/ingresos";
import { sigueHaber } from "@/lib/medios";
import { A_FUTURO, DE_HABER, DE_INGRESOS, DEL_TITULAR, PRINCIPALES } from "./enlaces";
import { MarcaLinguini } from "./logo";

type Rol = "yo" | "pareja";

const esActivo = (ruta: string, href: string) => (href === "/" ? ruta === "/" : ruta.startsWith(href));

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <MarcaLinguini className="size-8" />
      <span className="text-lg font-semibold tracking-tight">Linguini</span>
    </Link>
  );
}

/** Barra lateral (pantallas grandes). */
export function NavLateral({ rol, nombre, puedeCambiar }: { rol: Rol; nombre: string; puedeCambiar: boolean }) {
  const ruta = usePathname();
  const item = ({ href, texto, Icono }: (typeof PRINCIPALES)[number]) => (
    <Link
      key={href} href={href}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
        esActivo(ruta, href) ? "bg-marca/12 text-marca" : "text-tenue hover:bg-superficie-2 hover:text-tinta"
      }`}
    >
      <Icono className="size-[18px]" strokeWidth={2} />
      {texto}
    </Link>
  );
  return (
    <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-6 bg-superficie px-4 py-6 lg:flex">
      <div className="px-2"><Logo /></div>
      <Link href="/cargar" className="btn w-full !py-2.5"><Plus className="size-4" strokeWidth={2.5} />Cargar</Link>
      <nav className="flex flex-col gap-1">{PRINCIPALES.map(item)}</nav>
      <nav className="flex flex-col gap-1">
        <p className="px-3 pb-1 text-[11px] font-medium tracking-wide text-tenue/70 uppercase">Tus cuentas</p>
        {[...(sigueHaber(rol) ? DE_HABER : []), ...(sigueIngresos(rol) ? DE_INGRESOS : []), ...A_FUTURO, ...DEL_TITULAR].map(item)}
      </nav>
      <form action={salir} className="mt-auto flex items-center justify-between gap-2 rounded-xl bg-superficie-2 px-3 py-2.5">
        <span className="min-w-0 truncate text-sm">
          {nombre}
          {puedeCambiar && <Link href="/quien" className="block text-xs text-tenue hover:text-marca">Cambiar de persona</Link>}
        </span>
        <button aria-label="Salir" title="Salir" className="grid size-8 place-items-center rounded-full text-tenue hover:bg-linea hover:text-tinta">
          <LogOut className="size-4" />
        </button>
      </form>
    </aside>
  );
}

/** Pestañas de abajo (celular), con el botón de cargar en el medio. */
export function NavInferior() {
  const ruta = usePathname();
  const tab = (href: string, texto: string, Icono: typeof LayoutGrid, activo = esActivo(ruta, href)) => (
    <Link key={href} href={href} className={`flex flex-col items-center gap-1 py-1 text-[11px] font-medium ${activo ? "text-marca" : "text-tenue"}`}>
      <span className={`grid h-7 w-12 place-items-center rounded-full transition ${activo ? "bg-marca/15" : ""}`}>
        <Icono className="size-5" strokeWidth={2} />
      </span>
      {texto}
    </Link>
  );
  const enMas = ruta === "/mas" || [...DE_HABER, ...DE_INGRESOS, ...A_FUTURO, ...DEL_TITULAR].some((l) => ruta.startsWith(l.href));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 items-end bg-superficie/95 px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
      {tab("/", "Resumen", LayoutGrid)}
      {tab("/personales", "Personales", User)}
      <Link href="/cargar" aria-label="Cargar" className="mx-auto -mt-6 mb-1 grid size-14 place-items-center rounded-full bg-marca text-sobre-marca shadow-lg shadow-marca/25 transition active:scale-95">
        <Plus className="size-7" strokeWidth={2.5} />
      </Link>
      {tab("/compartido", "Compartidos", HeartHandshake)}
      {tab("/mas", "Más", Menu, enMas)}
    </nav>
  );
}

/** Armazón: barra lateral en pantallas grandes, pestañas abajo en el celular. */
export function Marco({ lateral, inferior, children }: { lateral: React.ReactNode; inferior: React.ReactNode; children: React.ReactNode }) {
  const ruta = usePathname();
  if (ruta === "/entrar" || ruta === "/quien") return <main className="min-h-full px-4 pt-[env(safe-area-inset-top)] [@media(display-mode:standalone)]:pt-[calc(env(safe-area-inset-top)+2.25rem)]">{children}</main>;
  return (
    <>
      {lateral}
      <header className="sticky top-0 z-20 flex items-center justify-between bg-papel/85 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] [@media(display-mode:standalone)]:pt-[calc(env(safe-area-inset-top)+2.25rem)] pb-3 backdrop-blur-md lg:hidden">
        <Logo />
        <Link href="/preguntar" aria-label="Preguntale" className={`grid size-10 place-items-center rounded-full ${ruta === "/preguntar" ? "bg-marca text-sobre-marca" : "bg-superficie-2 text-marca"}`}>
          <Sparkles className="size-5" />
        </Link>
      </header>
      <main className="lg:pl-60">
        <div className="mx-auto w-full min-w-0 max-w-6xl px-4 pt-2 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">{children}</div>
      </main>
      {inferior}
    </>
  );
}
