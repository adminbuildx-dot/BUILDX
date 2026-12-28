import { defineConfig } from "eslint/config";
import next from "eslint-config-next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig([
  {
    extends: [...next],
    rules: {
      // Loading data on mount is the established pattern in the console views.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);
