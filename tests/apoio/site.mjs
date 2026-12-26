// Gera o site como fica publicado, numa pasta temporária, e serve-o. "dados" é a pasta dos produtos.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');

export async function abrirSite(dados = path.join(raiz, 'tests/dados')) {
    const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'sonhos-site-'));
    execFileSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', path.join(raiz, 'scripts/juntar-site.mjs'), pasta, dados], { stdio: ['ignore', 'pipe', 'ignore'] });
    const servidor = spawn(process.execPath, [path.join(raiz, 'server.js'), pasta], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
    const base = await new Promise((resolve) => { servidor.stdout.on('data', (texto) => resolve(`${String(texto).match(/http:\S+/)[0]}/`)); });

    return {
        pasta,
        base,
        fechar: async () => {
            servidor.kill('SIGKILL');
            await fs.rm(pasta, { recursive: true, force: true });
        }
    };
}
