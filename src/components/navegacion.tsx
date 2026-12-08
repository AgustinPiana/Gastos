"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", texto: "Resumen" },
  { href: "/compartido", texto: "Compartido" },
  { href: "/movimientos", texto: "Movimientos" },
  { href: "/importar", texto: "Importar" },
  { href: "/reglas", texto: "Reglas" },
];

export function Navegacion() {
  const ruta = usePathname();
  if (ruta === "/entrar") return null;
  return (
    <nav className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {LINKS.map((l) => {
        const activo = l.href === "/" ? ruta === "/" : ruta.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={activo ? "text-tinta underline underline-offset-[6px]" : "text-tenue hover:text-tinta"}>
            {l.texto}
          </Link>
        );
      })}
    </nav>
  );
}
