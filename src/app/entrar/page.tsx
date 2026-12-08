import { FormularioEntrar } from "./formulario";

export const metadata = { title: "Entrar · Linguini" };

export default function Entrar() {
  return (
    <div className="mx-auto mt-24 w-full max-w-xs">
      <h1 className="text-2xl font-semibold tracking-tight">Linguini</h1>
      <p className="mt-1 text-sm text-tenue">Gastos de la casa.</p>
      <FormularioEntrar />
    </div>
  );
}
