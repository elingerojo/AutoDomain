// Precompila Tailwind CSS v4 desde src/styles.css hacia src/styles.tailwind.css.
// Se usa @tailwindcss/postcss directamente (la misma base que postcss.config.js)
// porque el pipeline de PostCSS del builder esbuild de Angular no completa la
// generación de utilidades (deja "@tailwind utilities" sin resolver).
// Ejecutar antes de `ng build` (ver scripts de package.json).
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const input = path.join(root, 'src', 'styles.css');
const output = path.join(root, 'src', 'styles.tailwind.css');

// Los @source de Tailwind se resuelven relativos al directorio de trabajo.
process.chdir(root);

const css = await fs.readFile(input, 'utf8');
const result = await postcss([tailwindcss]).process(css, { from: input });

await fs.writeFile(output, result.css);
console.log(`[tailwind] Generado ${path.relative(root, output)} (${result.css.length} bytes)`);
