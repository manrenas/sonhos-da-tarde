import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { definirProdutos, produtoPorId, produtosEmDestaque } from '../js/data/produtos.js';
import { problemasDe, produtosVisiveis } from '../js/data/validar.js';
import { criarPesquisa } from '../js/modules/search.js';
import { productCard } from '../js/modules/products.js';
import { prepararProdutos } from '../scripts/preparar-produtos.mjs';

const raizDoSite = new URL('../', import.meta.url);
const bom = { id: 'bolo', nome: 'Bolo', categoria: 'Salgados', preco: 100, imagem: 'assets/imagens/a.webp' };
const calado = (t) => t.mock.method(console, 'warn', () => {});

/* ---------- Catálogo publicado e configuração do painel ---------- */

test('o catálogo atual está bem preenchido e as fotos existem', () => {
    const produtos = JSON.parse(fs.readFileSync(new URL('data/produtos.json', raizDoSite), 'utf8'));
    assert.ok(produtos.length);
    assert.equal(new Set(produtos.map(({ id }) => id)).size, produtos.length);
    produtos.forEach((produto) => {
        assert.deepEqual(problemasDe(produto), [], produto.id);
        assert.ok(fs.existsSync(new URL(produto.imagem, raizDoSite)), produto.imagem);
    });
});

test('o painel conhece todos os campos do JSON (os que faltassem seriam apagados)', () => {
    const configuracao = fs.readFileSync(new URL('.pages.yml', raizDoSite), 'utf8');
    const campos = new Set([...configuracao.matchAll(/^ {6}- name: (\w+)$/gm)].map(([, nome]) => nome));
    const produtos = JSON.parse(fs.readFileSync(new URL('data/produtos.json', raizDoSite), 'utf8'));
    produtos.flatMap(Object.keys).forEach((campo) => assert.ok(campos.has(campo), campo));
    const categorias = [...configuracao.matchAll(/^ {12}- (.+)$/gm)].map(([, nome]) => nome);
    produtos.forEach(({ categoria }) => assert.ok(categorias.includes(categoria), categoria));
});

/* ---------- Site ---------- */

test('um produto mal preenchido é ignorado e os outros continuam', (t) => {
    calado(t);
    const maus = [null, 'texto', [], {}, { ...bom, id: 'a', nome: ' ' }, { ...bom, id: 'b', preco: '100' }, { ...bom, id: 'c', preco: 0 },
        { ...bom, id: 'd', imagem: null }, { ...bom, id: 'e', imagem: 'https://exemplo.com/x.webp' }, { ...bom, id: 'f', imagem: 'assets/../x' },
        { ...bom, id: undefined }, { ...bom, id: 'com espaço' }, { ...bom, id: 'g', categoria: null }, bom, { ...bom, nome: 'Repetido' }];
    assert.deepEqual(produtosVisiveis(maus).map(({ nome }) => nome), ['Bolo']);
    assert.throws(() => produtosVisiveis({}));
});

test('campos opcionais vazios não estragam o cartão nem a pesquisa', () => {
    definirProdutos([{ ...bom, descricao: null, unidade: null, etiqueta: null, alt: null, palavras: null }, { ...bom, id: 'b', palavras: [null, 'festa'] }]);
    const cartao = productCard(produtoPorId('bolo'));
    assert.doesNotMatch(cartao, /undefined|null/);
    assert.match(cartao, /alt="Bolo"/);
    assert.deepEqual(criarPesquisa([produtoPorId('bolo'), produtoPorId('b')])('festa').map(({ id }) => id), ['b']);
});

test('"Disponível" desligado esconde do site, da pesquisa e da lista', () => {
    const visiveis = produtosVisiveis([bom, { ...bom, id: 'escondido', nome: 'Escondido', destaque: true, disponivel: false }]);
    definirProdutos([bom, { ...bom, id: 'escondido', nome: 'Escondido', destaque: true, disponivel: false }]);
    assert.equal(produtoPorId('escondido'), null);
    assert.ok(produtosEmDestaque().every(({ id }) => id !== 'escondido'));
    assert.deepEqual(criarPesquisa(visiveis)('escondido'), []);
});

/* ---------- Script da Action ---------- */

function pasta(t, produtos) {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'sonhos-'));
    t.after(() => fs.rmSync(raiz, { recursive: true }));
    fs.mkdirSync(path.join(raiz, 'data'));
    fs.mkdirSync(path.join(raiz, 'assets/imagens'), { recursive: true });
    const json = path.join(raiz, 'data/produtos.json');
    const gravar = (lista) => fs.writeFileSync(json, JSON.stringify(lista, null, 2));
    gravar(produtos);
    return {
        raiz,
        json,
        gravar,
        ler: () => JSON.parse(fs.readFileSync(json, 'utf8')),
        foto: (nome) => path.join(raiz, 'assets/imagens', nome),
        git: (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: raiz, stdio: 'pipe' })
    };
}

const imagem = (width, height, cor = 'red') => sharp({ create: { width, height, channels: 3, background: cor } });

test('reduz, endireita e converte a foto, apaga a original e não a processa outra vez', async (t) => {
    const p = pasta(t, [{ ...bom, imagem: 'assets/imagens/Foto Nova.JPG' }]);
    // Metade esquerda vermelha e direita azul; com orientação 6 o vermelho fica em cima.
    await imagem(3000, 2000).composite([{ input: await imagem(1500, 2000, 'blue').png().toBuffer(), left: 1500, top: 0 }])
        .withMetadata({ orientation: 6 }).jpeg().toFile(p.foto('Foto Nova.JPG'));

    const { mudou, avisos } = await prepararProdutos(p.raiz);
    assert.ok(mudou);
    assert.deepEqual(avisos, []);
    assert.equal(p.ler()[0].imagem, 'assets/imagens/foto-nova.webp');
    assert.ok(!fs.existsSync(p.foto('Foto Nova.JPG')));

    const final = p.foto('foto-nova.webp');
    const { width, height, format, orientation, exif } = await sharp(final).metadata();
    assert.deepEqual([width, height, format, orientation, exif], [667, 1000, 'webp', undefined, undefined]);
    const cor = async (top) => [...await sharp(final).extract({ left: 300, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer()];
    const [cima, baixo] = [await cor(100), await cor(900)];
    assert.ok(cima[0] > 200 && cima[2] < 60, `em cima: ${cima}`);
    assert.ok(baixo[2] > 200 && baixo[0] < 60, `em baixo: ${baixo}`);

    const antes = [fs.readFileSync(final), fs.readFileSync(p.json)];
    const segunda = await prepararProdutos(p.raiz);
    assert.equal(segunda.mudou, false);
    assert.deepEqual(segunda.convertidas, []);
    assert.deepEqual([fs.readFileSync(final), fs.readFileSync(p.json)], antes);
});

test('fotos: não aumenta as pequenas, reduz WebP grandes e guarda as usadas noutras páginas', async (t) => {
    const p = pasta(t, ['pequena.png', 'grande.webp', 'pagina.jpg'].map((nome, n) => ({ ...bom, id: `p${n}`, imagem: `assets/imagens/${nome}` })));
    await imagem(300, 200).png().toFile(p.foto('pequena.png'));
    await imagem(1600, 800).webp().toFile(p.foto('grande.webp'));
    await imagem(500, 500).jpeg().toFile(p.foto('pagina.jpg'));
    fs.writeFileSync(path.join(p.raiz, 'blog.html'), '<img src="assets/imagens/pagina.jpg">');

    await prepararProdutos(p.raiz);
    assert.deepEqual(p.ler().map((produto) => produto.imagem), ['pequena', 'grande', 'pagina'].map((nome) => `assets/imagens/${nome}.webp`));
    const medidas = async (nome) => { const { width, height } = await sharp(p.foto(nome)).metadata(); return [width, height]; };
    assert.deepEqual(await medidas('pequena.webp'), [300, 200]);
    assert.deepEqual(await medidas('grande.webp'), [1000, 500]);
    assert.ok(fs.existsSync(p.foto('pagina.jpg')));
    assert.equal((await prepararProdutos(p.raiz)).mudou, false);
});

test('fotos em falta ou estragadas e campos vazios dão aviso, e o resto é preparado', async (t) => {
    const p = pasta(t, [{ ...bom, imagem: 'assets/imagens/falta.jpg' }, { ...bom, id: 'x', nome: 'Estragada', imagem: 'assets/imagens/m.jpg' }, null,
        { ...bom, id: 'y', preco: null, imagem: 'assets/imagens/boa.jpg' }]);
    fs.writeFileSync(p.foto('m.jpg'), 'isto não é uma foto');
    await imagem(2000, 2000).jpeg().toFile(p.foto('boa.jpg'));

    const { avisos } = await prepararProdutos(p.raiz);
    assert.equal(avisos.length, 4);
    assert.match(avisos[0], /a foto não existe/);
    assert.match(avisos[1], /Estragada.*estragada/);
    assert.match(avisos[3], /preço/);
    assert.equal(p.ler()[3].imagem, 'assets/imagens/boa.webp');
    assert.ok(fs.existsSync(p.foto('m.jpg')));
});

test('ids: criados sozinhos, únicos, e não mudam quando se edita o nome', async (t) => {
    const p = pasta(t, [bom, { ...bom, nome: 'Bolo (cópia)' }, { ...bom, id: undefined, nome: 'Pão de Ló!' }, { ...bom, id: '', nome: 'Bolo' }, { ...bom, id: null, nome: '???' }]);
    await imagem(100, 100).webp().toFile(p.foto('a.webp'));
    await prepararProdutos(p.raiz);
    const ids = p.ler().map(({ id }) => id);
    assert.deepEqual(ids, ['bolo', 'bolo-copia', 'pao-de-lo', 'bolo-2', 'produto']);
    assert.equal(Object.keys(p.ler()[2])[0], 'id');

    p.gravar(p.ler().map((produto) => ({ ...produto, nome: `${produto.nome} novo` })));
    await prepararProdutos(p.raiz);
    assert.deepEqual(p.ler().map(({ id }) => id), ids);
});

test('se o painel gravar por cima da Action, o id, a foto e os dados mantêm-se', async (t) => {
    const doPainel = [{ ...bom, id: undefined, nome: 'Bolo Novo', imagem: 'assets/imagens/k3j9.jpg' }];
    const p = pasta(t, doPainel);
    p.git('init', '-q');
    await imagem(1200, 1200).jpeg().toFile(p.foto('k3j9.jpg'));
    p.git('add', '.'); p.git('commit', '-qm', 'painel');
    await prepararProdutos(p.raiz);
    p.git('add', '.'); p.git('commit', '-qm', 'action');
    assert.equal(p.ler()[0].id, 'bolo-novo');

    p.gravar([{ ...doPainel[0], nome: 'Outro Nome' }]);
    p.git('add', '.'); p.git('commit', '-qm', 'painel outra vez');
    const { avisos } = await prepararProdutos(p.raiz);
    assert.deepEqual(avisos, []);
    const [produto] = p.ler();
    assert.deepEqual([produto.id, produto.nome, produto.imagem], ['bolo-novo', 'Outro Nome', 'assets/imagens/k3j9.webp']);
});

test('o texto escondido da foto sai quando a foto muda, e só nesse caso', async (t) => {
    const p = pasta(t, [{ ...bom, alt: 'Fatia' }, { ...bom, id: 'b', alt: 'Inteiro' }]);
    p.git('init', '-q');
    await imagem(100, 100).webp().toFile(p.foto('a.webp'));
    await imagem(100, 100).webp().toFile(p.foto('nova.webp'));
    p.git('add', '.'); p.git('commit', '-qm', '1');
    const lista = p.ler();
    lista[0].imagem = 'assets/imagens/nova.webp';
    lista[1].nome = 'Editado';
    p.gravar(lista);
    p.git('add', '.'); p.git('commit', '-qm', '2');
    await prepararProdutos(p.raiz);
    assert.deepEqual(p.ler().map(({ alt }) => alt), [undefined, 'Inteiro']);
});

test('um JSON que não é uma lista de produtos pára a Action sem gravar', async (t) => {
    const p = pasta(t, []);
    await assert.rejects(prepararProdutos(p.raiz), /lista de produtos/);
    fs.writeFileSync(p.json, '[{');
    await assert.rejects(prepararProdutos(p.raiz));
    assert.equal(fs.readFileSync(p.json, 'utf8'), '[{');
});
