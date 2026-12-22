import { readdirSync, readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/** Fonts and image decoders that the PDF reader fetches by name, only for documents that need them. */
function pdfReaderFiles(): Plugin {
  const root = new URL("./node_modules/pdfjs-dist/", import.meta.url);
  const files = ["cmaps", "standard_fonts", "wasm", "iccs"]
    .flatMap((folder) => readdirSync(new URL(`${folder}/`, root)).map((name) => `${folder}/${name}`))
    .filter((path) => !path.includes("quickjs"));
  return {
    name: "pdf-reader-files",
    configureServer(server) {
      server.middlewares.use("/pdfjs", (request, response, next) => {
        const path = decodeURIComponent((request.url ?? "").slice(1).split("?")[0]!);
        if (files.includes(path)) response.end(readFileSync(new URL(path, root)));
        else next();
      });
    },
    generateBundle() {
      for (const path of files) this.emitFile({ type: "asset", fileName: `pdfjs/${path}`, source: readFileSync(new URL(path, root)) });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    pdfReaderFiles(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "כנסים",
        short_name: "כנסים",
        description: "ניהול כנסים מדעיים",
        lang: "he",
        dir: "rtl",
        display: "standalone",
        start_url: "./",
        background_color: "#f2f6f5",
        theme_color: "#0d4f52",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      workbox: { globPatterns: ["**/*.{js,mjs,css,html,png,woff2}"], globIgnores: ["pdfjs/**"] },
    }),
  ],
});
