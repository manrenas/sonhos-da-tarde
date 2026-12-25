// Junta em _site só o que é público. Tudo o que não está nesta lista fica de fora.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTAS = ['assets', 'css', 'js', 'data'];
const FICHEIROS = ['robots.txt', 'sitemap.xml'];

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const destino = path.join(raiz, '_site');
const paginas = (await fs.readdir(raiz)).filter((nome) => nome.endsWith('.html'));

await fs.rm(destino, { recursive: true, force: true });
await fs.mkdir(destino);

for (const nome of [...paginas, ...FICHEIROS, ...PASTAS]) {
    await fs.cp(path.join(raiz, nome), path.join(destino, nome), {
        recursive: true,
        filter: (origem) => !path.basename(origem).startsWith('.') // .gitkeep, .DS_Store
    });
}

console.log(`_site pronto: ${paginas.length} páginas.`);
