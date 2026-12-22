import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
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
      workbox: { globPatterns: ["**/*.{js,css,html,png,woff2}"] },
    }),
  ],
});
