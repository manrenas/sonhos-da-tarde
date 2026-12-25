import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { categoriasDe, semResultadosHtml } from '../js/modules/catalogo.js';
import { productCard } from '../js/modules/products.js';
import { criarPesquisa, normalize } from '../js/modules/search.js';

const raiz = new URL('../', import.meta.url);
const ler = (ficheiro) => JSON.parse(fs.readFileSync(new URL(ficheiro, raiz), 'utf8'));
const produtos = ler('data/produtos.json');
const pesquisar = criarPesquisa(produtos, ler('data/sinonimos.json'));
const ids = (consulta) => pesquisar(consulta).map((produto) => produto.id);
const inclui = (consulta, esperados) => {
    const encontrados = ids(consulta);
    esperados.forEach((id) => assert.ok(encontrados.includes(id), `"${consulta}" devia incluir ${id}: ${encontrados}`));
};

const CHOCOLATE = ['bolo-chocolate-1', 'bolo-chocolate-2', 'bolo-chocolate-3', 'mini-bolo-chocolate', 'torta-chocolate'];
const AMENDOIM = ['bolo-amendoim', 'mini-bolo-amendoim'];
const iguais = (consulta, esperados) => assert.deepEqual(ids(consulta).sort(), [...esperados].sort(), consulta);

test('"bolo" inclui o Bolo Simples e os três Mini Bolos', () => {
    inclui('bolo', ['bolo-simples', 'mini-bolo-chocolate', 'mini-bolo-maracuja', 'mini-bolo-amendoim']);
});

test('"bolo" mostra primeiro os que têm bolo no nome, sem limite de resultados', () => {
    const encontrados = pesquisar('bolo');
    const comBolo = produtos.filter((produto) => normalize(produto.nome).includes('bolo'));
    assert.ok(encontrados.length > 8);
    assert.ok(encontrados.slice(0, comBolo.length).every((produto) => comBolo.includes(produto)));
});

test('"choclate" encontra os de chocolate', () => iguais('choclate', CHOCOLATE));
test('"rissol" encontra Rissóis', () => iguais('rissol', ['rissois']));
test('"ginguba" encontra os de amendoim', () => iguais('ginguba', AMENDOIM));
test('"aniversário" mostra primeiro o Bolo de Aniversário', () => assert.equal(ids('aniversário')[0], 'bolo-aniversario'));
test('"pão francês" encontra o Francês', () => iguais('pão francês', ['pao-frances']));

test('"pudim" mostra a mensagem de sem resultados', () => {
    iguais('pudim', []);
    const html = semResultadosHtml('pudim');
    assert.match(html, /Não encontrámos “pudim”/);
    assert.match(html, /Perguntar no WhatsApp/);
    assert.match(html, /wa\.me\/244926907474\?text=[^"]*pudim/);
});

test('ignora acentos, maiúsculas, ordem e palavras de ligação', () => {
    for (const consulta of ['bolo de chocolate', 'CHOCOLATE BOLO', 'bolo com chocolate', '  Chocolate,  bolo! ']) {
        assert.deepEqual(ids(consulta), ids('bolo chocolate'), consulta);
    }
    assert.deepEqual(ids('pao frances'), ids('PÃO FRANCÊS'));
});

test('aceita singular e plural', () => {
    for (const [a, b] of [['pão', 'pães'], ['bolo', 'bolos'], ['torta', 'tortas'], ['coxinha', 'coxinhas'], ['donut', 'donuts'], ['charuto', 'charutos']]) {
        assert.deepEqual(ids(a).sort(), ids(b).sort(), `${a}/${b}`);
        assert.ok(ids(a).length, a);
    }
});

test('aceita pequenos erros, também em sinónimos e a meio da escrita', () => {
    iguais('amendoin', AMENDOIM);
    iguais('gingba', AMENDOIM);
    iguais('chocla', CHOCOLATE);
    iguais('chocoalte', CHOCOLATE);
    inclui('piza', ['mini-pizzas']);
    inclui('bagete', ['baguete']);
});

test('não aceita erros em palavras curtas nem traz resultados absurdos', () => {
    for (const consulta of ['pau', 'cao', 'cola', 'sushi', 'hamburguer', 'xyz', '???']) {
        iguais(consulta, []);
    }
});

test('"bolinho" encontra o mesmo que "bolo"', () => {
    assert.deepEqual(ids('bolinho').sort(), ids('bolo').sort());
    assert.deepEqual(ids('bolinhos').sort(), ids('bolo').sort());
});

test('ignora palavras que não existem no catálogo', () => {
    assert.equal(ids('bolo de aniversário para criança')[0], 'bolo-aniversario');
    assert.deepEqual(ids('doces festa'), ids('doces'));
    assert.ok(ids('doces festa').length);
    iguais('pudim caseirinho', []);
});

test('o preço não entra na pesquisa', () => {
    iguais('30000', []);
    iguais('30.000 Kz', []);
});

test('sem texto devolve todos os produtos', () => assert.equal(pesquisar('  ').length, produtos.length));

test('todo o texto inserido no HTML é protegido', () => {
    const mau = '<img src=x onerror="alert(1)">\'';
    const produto = { id: mau, nome: mau, categoria: mau, descricao: mau, unidade: mau, etiqueta: mau, imagem: mau, alt: mau, preco: 1 };
    for (const html of [semResultadosHtml(mau, { categoria: mau, sugestoes: [produto] }), productCard(produto, { catalogo: true })]) {
        assert.doesNotMatch(html, /<img src=x|onerror="/);
    }
});

test('dados dos produtos completos', () => {
    assert.equal(new Set(produtos.map((produto) => produto.id)).size, produtos.length);
    for (const produto of produtos) {
        assert.match(produto.id, /^[a-z0-9-]+$/);
        assert.ok(produto.nome && produto.categoria && produto.descricao && produto.preco > 0, produto.id);
        assert.ok(fs.existsSync(new URL(produto.imagem, raiz)), produto.imagem);
    }
    const categorias = categoriasDe(produtos);
    assert.equal(new Set(categorias.map(({ slug }) => slug)).size, categorias.length);
});
