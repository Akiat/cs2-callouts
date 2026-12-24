import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  const base = process.env.VITE_BASE ?? "/";
  return {
  base,
  plugins: [
    react(),
    ...(mode === "test"
      ? []
      : [
          VitePWA({
            registerType: "autoUpdate",
            includeManifestIcons: false,
            manifest: {
              name: "CS2 Callouts Trainer",
              short_name: "Callouts",
              description:
                "CS2 callout trainer with Classic, Reverse, Mastery and Explore modes.",
              theme_color: "#0d0f12",
              background_color: "#0d0f12",
              display: "standalone",
              start_url: ".",
              scope: ".",
              icons: [
                {
                  src: "icons/icon-192.png",
                  sizes: "192x192",
                  type: "image/png",
                  purpose: "any",
                },
                {
                  src: "icons/icon-512.png",
                  sizes: "512x512",
                  type: "image/png",
                  purpose: "any maskable",
                },
                {
                  src: "icons/icon.svg",
                  sizes: "any",
                  type: "image/svg+xml",
                  purpose: "any",
                },
              ],
            },
            workbox: {
              globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"],
              maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
              cleanupOutdatedCaches: true,
              clientsClaim: true,
              skipWaiting: true,
            },
          }),
        ]),
  ],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    restoreMocks: true,
  },
};
});
