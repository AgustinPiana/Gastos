import { Encabezado } from "@/components/ui";
import { apodoPareja } from "@/lib/config";
import { Validacion } from "./validacion";

export const metadata = { title: "Importar · Linguini" };

export default function Importar() {
  return (
    <>
      <Encabezado titulo="Importar" bajada="Subí los resúmenes, revisá lo que Linguini propone y guardá." />
      <Validacion apodo={apodoPareja()} />
    </>
  );
}
