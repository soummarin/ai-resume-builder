import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ command }) => ({
  server: { port: 8080 },
  resolve: { dedupe: ["react", "react-dom", "@tanstack/react-query"] },
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      // src/server.ts wraps the framework entry to add security headers and an error page.
      server: { entry: "server" },
      importProtection: { behavior: "error" },
    }),
    // Packages the build as a Cloudflare Worker. The dev server does not need it.
    command === "build" &&
      nitro({
        preset: "cloudflare-module",
        // Browser tests build against local services; a separate folder keeps that out of a deploy.
        ...(process.env.BUILD_OUTPUT_DIR && { output: { dir: process.env.BUILD_OUTPUT_DIR } }),
      }),
    react(),
  ],
}));
