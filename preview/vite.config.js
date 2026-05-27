import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    fs: {
      allow: [dirname, path.resolve(dirname, "..")],
    },
  },
  resolve: {
    alias: {
      react: path.resolve(dirname, "node_modules/react"),
      "react-dom": path.resolve(dirname, "node_modules/react-dom"),
      "lucide-react": path.resolve(dirname, "node_modules/lucide-react/dist/esm/lucide-react.js"),
    },
  },
});
