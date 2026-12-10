import { Suspense } from "react";
import { Encabezado } from "@/components/ui";
import { rolActual } from "@/lib/acceso";
import { apodoDelOtro } from "@/lib/config";
import { Validacion } from "./validacion";

export const metadata = { title: "Importar · Linguini" };

export default function Importar() {
  return (
    <>
      <Encabezado titulo="Importar" bajada="Subí los resúmenes, revisá lo que Linguini propone y guardá." />
      <Suspense fallback={null}>
        <SegunQuien />
      </Suspense>
    </>
  );
}

async function SegunQuien() {
  const rol = (await rolActual()) ?? "yo";
  const formatos = rol === "yo"
    ? "PDF de Santander, .txt de Macro, CSV de Mercado Pago. Podés subir varios juntos."
    : "El CSV del resumen de cuenta de Mercado Pago. Podés subir varios juntos.";
  return <Validacion rol={rol} apodo={apodoDelOtro(rol)} formatos={formatos} />;
}
