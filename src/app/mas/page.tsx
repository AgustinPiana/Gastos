import { ChevronRight, LogOut, Users } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { A_FUTURO, DE_HABER, DE_INGRESOS, DEL_TITULAR } from "@/components/enlaces";
import { sigueIngresos } from "@/lib/ingresos";
import { sigueHaber } from "@/lib/medios";
import { Encabezado } from "@/components/ui";
import { contraseniaCompartida, rolActual } from "@/lib/acceso";
import { apodoPareja, apodoTitular } from "@/lib/config";
import { salir } from "../entrar/acciones";

export const metadata = { title: "Más · Linguini" };

export default function Mas() {
  return (
    <>
      <Encabezado titulo="Más" />
      <Suspense fallback={null}>
        <Opciones />
      </Suspense>
    </>
  );
}

async function Opciones() {
  const rol = (await rolActual()) ?? "yo";
  return (
    <div className="space-y-4">
      <nav className="panel !p-2">
        {[...(sigueHaber(rol) ? DE_HABER : []), ...(sigueIngresos(rol) ? DE_INGRESOS : []), ...A_FUTURO, ...DEL_TITULAR].map(({ href, texto, Icono }) => (
          <Link key={href} href={href} className="flex items-center gap-3 rounded-xl px-3 py-3.5 hover:bg-superficie-2">
            <span className="grid size-9 place-items-center rounded-full bg-superficie-2 text-marca"><Icono className="size-[18px]" /></span>
            <span className="flex-1 font-medium">{texto}</span>
            <ChevronRight className="size-4 text-tenue" />
          </Link>
        ))}
      </nav>
      {contraseniaCompartida() && (
        <Link href="/quien" className="panel flex items-center gap-3 !py-4 hover:bg-superficie-2">
          <span className="grid size-9 place-items-center rounded-full bg-superficie-2 text-marca"><Users className="size-[18px]" /></span>
          <span className="flex-1 font-medium">Cambiar de persona</span>
          <ChevronRight className="size-4 text-tenue" />
        </Link>
      )}
      <form action={salir} className="panel flex items-center justify-between !py-4">
        <span className="text-sm">
          <span className="block text-xs text-tenue">Entraste como</span>
          {rol === "yo" ? apodoTitular() : apodoPareja()}
        </span>
        <button className="btn-sec"><LogOut className="size-4" />Salir</button>
      </form>
    </div>
  );
}
