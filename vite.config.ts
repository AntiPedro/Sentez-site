import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Wasmer SDK (SharedArrayBuffer) çapraz-köken yalıtım ister; ajan terminali ana sayfaya iframe olarak gömüldüğü için ana sayfa da yalıtılır. */
const isolateRunner = (): Plugin => {
  const mw = (req: { url?: string }, res: { setHeader: (k: string, v: string) => void }, next: () => void) => {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    // runner*: require-corp (Safari dahil); ana uygulama: credentialless (üçüncü taraf kaynakları bozmaz)
    res.setHeader("Cross-Origin-Embedder-Policy", req.url?.startsWith("/runner") ? "require-corp" : "credentialless");
    next();
  };
  return { name: "isolate-runner", configureServer: (s) => void s.middlewares.use(mw), configurePreviewServer: (s) => void s.middlewares.use(mw) };
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), isolateRunner()],
  optimizeDeps: { exclude: ["@wasmer/sdk"] },
  worker: { format: "es" },
  build: {
    rollupOptions: { input: { main: path.resolve(__dirname, "index.html"), runner: path.resolve(__dirname, "runner.html"), runnerAgent: path.resolve(__dirname, "runner-agent.html") } },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
