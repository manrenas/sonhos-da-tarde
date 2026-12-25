// Junta em _site só o que é público, já preparado para abrir depressa:
// - os módulos de js/ ficam num só ficheiro, e js/inicio.js vai dentro das páginas;
// - os logótipos do cabeçalho vão dentro do CSS;
// - imagens e letras levam "?v=" com o resumo do conteúdo. Ficam guardadas um ano no navegador
//   (ver _headers) e uma foto trocada com o mesmo nome tem outro "?v=", por isso aparece logo.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const destino = path.resolve(process.argv[2] ?? path.join(raiz, '_site'));
const FICHEIROS = ['robots.txt', 'sitemap.xml', '_headers'];
// As letras originais e os ícones que já estão no HTML não são pedidos por nenhuma página.
const DISPENSADOS = /^\.|\.ttf$|^README\.txt$|^(lista|lua|lupa|sol)\.svg$/;

const ler = (nome) => fs.readFile(path.join(raiz, nome), 'utf8');
const gravar = async (nome, texto) => {
    await fs.mkdir(path.dirname(path.join(destino, nome)), { recursive: true });
    await fs.writeFile(path.join(destino, nome), texto);
};

const versoes = new Map();
async function comVersao(caminho) {
    if (!versoes.has(caminho)) {
        const dados = await fs.readFile(path.join(raiz, decodeURI(caminho)));
        versoes.set(caminho, `${caminho}?v=${createHash('sha256').update(dados).digest('hex').slice(0, 10)}`);
    }
    return versoes.get(caminho);
}

async function substituir(texto, padrao, trocar) {
    const trocas = await Promise.all([...texto.matchAll(padrao)].map((partes) => trocar(...partes)));
    return texto.replace(padrao, () => trocas.shift());
}

// A imagem de partilha tem endereço completo e fica sem versão.
const versionar = (texto) => substituir(texto, /(?<!\.dev\/)assets\/[^"'()?#<>]+\.\w+/g, comVersao);

await fs.rm(destino, { recursive: true, force: true });
await fs.mkdir(destino, { recursive: true });
await fs.cp(path.join(raiz, 'assets'), path.join(destino, 'assets'), {
    recursive: true,
    filter: (origem) => !DISPENSADOS.test(path.basename(origem))
});
await Promise.all(FICHEIROS.map((nome) => fs.copyFile(path.join(raiz, nome), path.join(destino, nome))));

// JavaScript
const alvo = ['es2022', 'chrome100', 'safari15.4', 'firefox100'];
await build({
    entryPoints: [path.join(raiz, 'js/main.js')], outfile: path.join(destino, 'js/main.js'),
    bundle: true, minify: true, format: 'esm', target: alvo, charset: 'utf8', logLevel: 'warning'
});

// CSS
let css = await substituir(await ler('css/style.css'), /url\('\.\.\/(assets\/imagens\/logo-tema-\w+\.webp)'\)/g, async (_, caminho) => (
    `url(data:image/webp;base64,${await fs.readFile(path.join(raiz, caminho), 'base64')})`
));
css = await versionar(css);
await gravar('css/style.css', (await transform(css, { loader: 'css', minify: true, charset: 'utf8' })).code);

// Produtos: as fotos escolhidas no painel também levam versão. Uma foto em falta fica como está.
const produtos = JSON.parse(await ler('data/produtos.json'));
for (const produto of produtos) {
    produto.imagem = await comVersao(produto.imagem).catch(() => produto.imagem);
}
await gravar('data/produtos.json', JSON.stringify(produtos));
await gravar('data/sinonimos.json', JSON.stringify(JSON.parse(await ler('data/sinonimos.json'))));

// Páginas
const whats = `data:image/png;base64,${await fs.readFile(path.join(raiz, 'assets/icones/whats.png'), 'base64')}`;
const paginas = (await fs.readdir(raiz)).filter((nome) => nome.endsWith('.html'));
for (const nome of paginas) {
    const html = await substituir(await ler(nome), /<script src="(js\/[\w-]+\.js)"><\/script>/g, async (_, caminho) => (
        `<script>${(await transform(await ler(caminho), { minify: true, charset: 'utf8' })).code.trim()}</script>`
    ));
    // O ícone do botão flutuante, para o círculo verde nunca aparecer vazio.
    const comIcone = html.replace(/(class="whatsapp"[^>]*>\s*<img src=")assets\/icones\/whats\.png/, `$1${whats}`);
    await gravar(nome, await versionar(comIcone));
}

console.log(`_site pronto: ${paginas.length} páginas.`);
