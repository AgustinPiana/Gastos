import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // la base en memoria (PGlite) tarda en arrancar cuando corren todos los archivos a la vez
    testTimeout: 15_000,
  },
});
