import { apodoPareja } from "@/lib/config";
import { Validacion } from "./validacion";

export const metadata = { title: "Importar · Linguini" };

export default function Importar() {
  return (
    <>
      <h1 className="mt-6 mb-8 text-3xl font-semibold tracking-tight">Importar</h1>
      <Validacion apodo={apodoPareja()} />
    </>
  );
}
