// Junta em _site só o que é público, já preparado para abrir depressa:
// - os módulos de js/ ficam num só ficheiro, e js/inicio.js vai dentro das páginas;
// - os cartões provisórios são feitos com os produtos, para terem a altura certa;
// - a folha de estilos, com as letras, vai dentro de cada página: com 3G, o Início aparece 0,8 s mais cedo;
// - os logótipos do cabeçalho vão dentro do CSS;
// - imagens e letras levam "?v=" com o resumo do conteúdo. Ficam guardadas um ano no navegador
//   (ver _headers) e uma foto trocada com o mesmo nome tem outro "?v=", por isso aparece logo.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';
import { definirProdutos, formatarPrecoProduto, produtosEmDestaque } from '../js/data/produtos.js';
import { produtosVisiveis } from '../js/data/validar.js';
import { categoriasDe } from '../js/modules/catalogo.js';
import { escapeHtml } from '../js/modules/html.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const destino = path.resolve(process.argv[2] ?? path.join(raiz, '_site'));
// Pasta dos produtos: os testes usam outra.
const dados = path.resolve(process.argv[3] ?? path.join(raiz, 'data'));
const FICHEIROS = ['robots.txt', 'sitemap.xml', '_headers'];
// As letras originais (.ttf) não são pedidas por nenhuma página.
const DISPENSADOS = /^\.|\.ttf$|^README\.txt$/;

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
// As duas letras de quase todo o texto também: a página nunca se mostra com outra e depois muda.
css = await substituir(css, /url\('\.\.\/(assets\/fonts\/Poppins\/Poppins-(?:Regular|Bold)\.woff2)'\)/g, async (_, caminho) => (
    `url(data:font/woff2;base64,${await fs.readFile(path.join(raiz, caminho), 'base64')})`
));
css = await versionar(css);
// As páginas estão todas na raiz: dentro delas, os endereços deixam de precisar de "../".
const estilos = `<style>${(await transform(css, { loader: 'css', minify: true, charset: 'utf8' })).code.trim().replaceAll('url(../', 'url(').replaceAll('url("../', 'url("')}</style>`
    // Mesmo dentro da página, a letra só é preparada quando se pede: pede-se antes do primeiro desenho.
    + `<script>document.fonts&&['','700 '].forEach(function(p){document.fonts.load(p+'1em Poppins')})</script>`;
if (/\.\.\/|<\/style>.*<\/style>/s.test(estilos)) throw new Error('css/style.css: endereço que não se consegue pôr na página');

// Produtos: só os que o site mostra. Os escondidos ou mal preenchidos no painel não saem daqui: nem para os
// cartões provisórios, nem para o contador da lista.
// As fotos também levam versão. Uma foto em falta fica como está, e o site põe o símbolo da casa.
const visiveis = produtosVisiveis(JSON.parse(await fs.readFile(path.join(dados, 'produtos.json'), 'utf8')));
const produtos = definirProdutos(await Promise.all(visiveis.map(async (produto) => (
    { ...produto, imagem: await comVersao(produto.imagem).catch(() => produto.imagem) }
))));
if (!produtos.length) throw new Error('data/produtos.json: nenhum produto para mostrar');
await gravar('data/produtos.json', JSON.stringify(produtos));
await gravar('data/sinonimos.json', JSON.stringify(JSON.parse(await fs.readFile(path.join(dados, 'sinonimos.json'), 'utf8'))));

// Cartões provisórios: a mesma estrutura dos verdadeiros (js/modules/products.js e catalogo.js), com o texto transparente.
const provisorio = (produto, catalogo) => `<div class="produto-card${catalogo ? ' catalogo-card' : ''} provisorio" aria-hidden="true" data-provisorio="${escapeHtml(produto.id)}">`
    + '<i class="provisorio-foto"></i><div class="produto-info">'
    + (produto.etiqueta ? `<span class="produto-etiqueta">${escapeHtml(produto.etiqueta)}</span>` : '')
    + `<h3>${escapeHtml(produto.nome)}</h3><p>${escapeHtml(produto.descricao)}</p>`
    + `<span class="produto-preco">${escapeHtml(formatarPrecoProduto(produto))}</span>`
    + '<div class="produto-acoes"><i class="btn">Adicionar à lista</i><i class="btn btn-outline-dark">Pedir no WhatsApp</i></div></div></div>';

const catalogoProvisorio = categoriasDe(produtos).map(({ nome }, i) => '<div class="categoria-produtos">'
    + `<div class="categoria-cabecalho provisorio" aria-hidden="true"><span>${String(i + 1).padStart(2, '0')}</span><h2>${escapeHtml(nome)}</h2></div>`
    + `<div class="produtos-grid produtos-grid-catalogo">${produtos.filter(({ categoria }) => categoria === nome).map((produto) => provisorio(produto, true)).join('')}</div></div>`).join('');

const filtrosProvisorios = ['Todos', ...categoriasDe(produtos).map(({ nome }) => nome)]
    .map((nome) => `<i class="filtro provisorio" aria-hidden="true">${escapeHtml(nome)}</i>`).join('');

function comProvisorios(html) {
    const zona = /(data-(featured-products|catalogo-resultados)>)\s*<!-- Provisórios[\s\S]*?<!-- fim -->/;
    return html
        .replace(zona, (_, abertura, tipo) => abertura + (tipo === 'catalogo-resultados'
            ? catalogoProvisorio
            : produtosEmDestaque().map((produto) => provisorio(produto)).join('')))
        .replace(/<!-- filtros -->[\s\S]*?<!-- fim filtros -->/, () => filtrosProvisorios);
}

// Páginas
const existentes = JSON.stringify(produtos.map(({ id }) => id));
const whats = `data:image/png;base64,${await fs.readFile(path.join(raiz, 'assets/icones/whats.png'), 'base64')}`;
const paginas = (await fs.readdir(raiz)).filter((nome) => nome.endsWith('.html'));
for (const nome of paginas) {
    const html = await substituir(comProvisorios(await ler(nome)), /<script src="(js\/[\w-]+\.js)"><\/script>/g, async (_, caminho) => (
        `<script>${(await transform((await ler(caminho)).replace('EXISTENTES = null', () => `EXISTENTES = ${existentes}`), { minify: true, charset: 'utf8' })).code.trim()}</script>`
    ));
    // O ícone do botão flutuante, para o círculo verde nunca aparecer vazio.
    const comIcone = html.replace(/(class="whatsapp"[^>]*>\s*<img src=")assets\/icones\/whats\.png/, `$1${whats}`);
    const folha = '<link rel="stylesheet" href="css/style.css">';
    if (!comIcone.includes(folha)) throw new Error(`${nome}: falta a folha de estilos`);
    await gravar(nome, (await versionar(comIcone.replace(/\s*<link rel="preload"[^>]*Poppins[^>]*>/g, ''))).replace(folha, () => estilos));
}

console.log(`_site pronto: ${paginas.length} páginas.`);
