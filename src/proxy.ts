import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_ACCESO, tokenValido } from "./lib/acceso";

export async function proxy(request: NextRequest) {
  if (await tokenValido(request.cookies.get(COOKIE_ACCESO)?.value)) return NextResponse.next();
  return NextResponse.redirect(new URL("/entrar", request.url));
}

export const config = {
  // todo menos la pantalla de entrada y los archivos estáticos
  matcher: ["/((?!entrar|_next/static|_next/image|favicon.ico).*)"],
};
