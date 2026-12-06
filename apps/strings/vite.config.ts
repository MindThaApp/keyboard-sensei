import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const pkg = (name: string, file = "index.ts") => path.join(root, "packages", name, "src", file);

export default defineConfig({
  plugins: [react()],
  base: "./",
  resolve: {
    alias: {
      "@keyboard-sensei/shared-types": pkg("shared-types"),
      "@keyboard-sensei/audio-analysis": pkg("audio-analysis"),
      "@keyboard-sensei/music-theory/violin": pkg("music-theory", "violin.ts"),
      "@keyboard-sensei/music-theory": pkg("music-theory"),
    },
  },
});
