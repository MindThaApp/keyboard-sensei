import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { APP_NAME, APP_TAGLINE } from "./src/config/app";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const pkg = (name: string, file = "index.ts") => path.join(root, "packages", name, "src", file);

const manifest = {
  name: APP_NAME,
  short_name: APP_NAME,
  description: APP_TAGLINE,
  start_url: "./",
  scope: "./",
  display: "standalone",
  background_color: "#f6f4ef",
  theme_color: "#14171f",
  icons: [
    { src: "icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

/** Puts the app name in the page and manifest, and writes the offline worker with the list of built files. */
function appShell(): Plugin {
  return {
    name: "app-shell",
    transformIndexHtml: (html) => html.replace(/%APP_NAME%/g, APP_NAME),
    generateBundle(_, bundle) {
      const text = JSON.stringify(manifest, null, 2);
      this.emitFile({ type: "asset", fileName: "manifest.webmanifest", source: text });
      const publicFiles = readdirSync(path.join(here, "public"));
      const built = Object.keys(bundle).filter((f) => f !== "index.html" && !f.endsWith(".map"));
      const files = ["./", ...new Set([...built, ...publicFiles, "manifest.webmanifest"])].sort();
      const hash = createHash("sha256").update(text).update(files.join());
      for (const f of publicFiles) hash.update(readFileSync(path.join(here, "public", f)));
      hash.update(readFileSync(path.join(here, "index.html")));
      const sw = readFileSync(path.join(here, "scripts/sw-template.js"), "utf8")
        .replace("__VERSION__", hash.digest("hex").slice(0, 12))
        .replace("__FILES__", JSON.stringify(files));
      this.emitFile({ type: "asset", fileName: "sw.js", source: sw });
    },
  };
}

export default defineConfig({
  plugins: [react(), appShell()],
  base: "./",
  build: { chunkSizeWarningLimit: 1200 },
  resolve: {
    alias: {
      "@keyboard-sensei/shared-types": pkg("shared-types"),
      "@keyboard-sensei/audio-analysis/testing": pkg("audio-analysis", "testing/index.ts"),
      "@keyboard-sensei/audio-analysis": pkg("audio-analysis"),
      "@keyboard-sensei/music-theory/violin": pkg("music-theory", "violin.ts"),
      "@keyboard-sensei/music-theory": pkg("music-theory"),
    },
  },
});
