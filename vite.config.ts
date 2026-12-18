import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nimiAppVitePlugin } from "@nimiplatform/app-tools/vite";

const repoRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const isWebCarrier =
    mode === "web" ||
    mode === "web-release" ||
    process.env.NIMI_APP_CARRIER === "web";
  const outDir = path.resolve(
    repoRoot,
    isWebCarrier ? "dist-web" : "dist/renderer",
  );

  return {
    root: repoRoot,
    base: "./",
    plugins: [
      nimiAppVitePlugin({
        root: repoRoot,
        ...(isWebCarrier ? { env: { NIMI_APP_CARRIER: "web" } } : {}),
      }),
      react(),
    ],
    server: {
      host: "127.0.0.1",
      port: 4437,
      strictPort: true,
    },
    build: {
      outDir,
      emptyOutDir: true,
      sourcemap: false,
      minify: true,
    },
  };
});
