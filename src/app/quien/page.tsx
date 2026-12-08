import { Suspense } from "react";
import { MarcaLinguini } from "@/components/logo";
import { estadoActual } from "@/lib/acceso";
import { apodoPareja, apodoTitular } from "@/lib/config";
import { Elegir } from "./elegir";

export const metadata = { title: "¿Quién sos? · Linguini" };

export default function Quien() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center py-10">
      <MarcaLinguini className="size-14" />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">¿Quién sos?</h1>
      <p className="mt-1 text-sm text-tenue">Cada uno ve sus gastos personales; lo compartido lo ven los dos.</p>
      <Suspense fallback={null}>
        <Opciones />
      </Suspense>
    </div>
  );
}

async function Opciones() {
  const actual = await estadoActual();
  return <Elegir personas={[["yo", apodoTitular()], ["pareja", apodoPareja()]]} actual={actual === "elegir" ? null : actual} />;
}
