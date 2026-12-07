import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const pkg = (name: string, file = "index.ts") => path.join(root, "packages", name, "src", file);

export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@keyboard-sensei/shared-types": pkg("shared-types"),
      "@keyboard-sensei/audio-analysis": pkg("audio-analysis"),
      "@keyboard-sensei/music-theory/violin": pkg("music-theory", "violin.ts"),
      "@keyboard-sensei/music-theory": pkg("music-theory"),
    },
  },
  test: { environment: "jsdom", passWithNoTests: true },
});
