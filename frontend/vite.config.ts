import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Em desenvolvimento a interface roda no Vite (porta 5173) e encaminha /api
// para o WildFly. No build de produção os arquivos são publicados pelo próprio
// WildFly em /app, sem necessidade de servidor Node em runtime.
function normalizeBase(value: string): string {
  const withLeadingSlash = value.startsWith("/") ? value : `/${value}`;
  return withLeadingSlash.endsWith("/") ? withLeadingSlash : `${withLeadingSlash}/`;
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backend = env.SIGEU_BACKEND_URL || "http://localhost:8080";
  const base = normalizeBase(env.SIGEU_BASE_PATH || (command === "build" ? "/app/" : "/"));

  const proxy = {
    "/api": {
      target: backend,
      changeOrigin: false,
    },
  };

  return {
    base,
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy,
    },
    preview: {
      port: 5173,
      strictPort: true,
      proxy,
    },
  };
});
