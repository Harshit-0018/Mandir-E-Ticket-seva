import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildTailwindThemeCss, buildTokensCss } from "./css.js";

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "tokens.css"), buildTokensCss());
writeFileSync(join(outDir, "theme.css"), buildTailwindThemeCss());
