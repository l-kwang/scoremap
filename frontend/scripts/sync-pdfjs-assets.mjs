import { cp, mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = new URL("../node_modules/pdfjs-dist/", import.meta.url);
const { version } = JSON.parse(await readFile(new URL("package.json", source), "utf8"));
const target = new URL(`../public/pdfjs/${version}/`, import.meta.url);
await mkdir(target, { recursive: true });
for (const name of ["cmaps", "standard_fonts", "wasm", "iccs", "LICENSE"]) {
  await cp(fileURLToPath(new URL(name, source)), fileURLToPath(new URL(name, target)), {
    recursive: true,
  });
}
