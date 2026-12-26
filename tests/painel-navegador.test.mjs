// O que se faz no painel, visto num Chrome a sério, no site como fica publicado.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { abrirChrome, esperar, procurarChrome } from './apoio/chrome.mjs';
import { abrirSite } from './apoio/site.mjs';

const skip = procurarChrome() ? false : 'Chrome não encontrado';
const foto = (nome) => `assets/imagens/${nome}.webp`;
const produto = (id, mudancas) => ({ id, nome: `Produto ${id}`, categoria: 'Salgados', descricao: 'Uma descrição curta.', preco: 1000, imagem: foto('bolo-de-coco'), destaque: true, disponivel: true, ...mudancas });
const PRODUTOS = [
    produto('d1', { etiqueta: 'Encomenda', aPartirDe: true, unidade: '12 Unidades' }),
    produto('escondido', { disponivel: false, categoria: 'Charutos' }),
    produto('simples', { destaque: false }),
    produto('d2', { nome: 'Um nome comprido que ocupa mais do que uma linha no cartão', descricao: 'Uma descrição muito comprida, com várias frases. '.repeat(4), categoria: 'Pão' }),
    produto('sem-preco', { preco: null }),
    null,
    produto('d3', { descricao: null, etiqueta: '', unidade: null, alt: null, palavras: null }),
    produto('sem-foto', { imagem: null }),
    produto('d1', { nome: 'Código repetido' }),
    produto('d4', { imagem: foto('nao-existe') }),
    produto('d5', { nome: '<b>Aspas "e" sinais</b> & mais' }),
    produto('d6'),
    produto('d7'),
    produto('d8')
];
const DESTAQUES = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'];
const VISIVEIS = ['d1', 'simples', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'];
const LISTA = ['d1', 'escondido', 'sem-preco', 'sem-foto'].map((id) => ({ id, quantity: 2 }));
const ids = (atributo) => `[...document.querySelectorAll('[${atributo}]')].map((cartao) => cartao.getAttribute('${atributo}'))`;

let dados;
let site;
let chrome;

before(async () => {
    if (skip) return;
    dados = await fs.mkdtemp(path.join(os.tmpdir(), 'sonhos-dados-'));
    await fs.writeFile(path.join(dados, 'produtos.json'), JSON.stringify(PRODUTOS));
    await fs.writeFile(path.join(dados, 'sinonimos.json'), '{}');
    site = await abrirSite(dados);
    chrome = await abrirChrome();
});

after(async () => {
    await chrome?.fechar();
    await site?.fechar();
    if (dados) await fs.rm(dados, { recursive: true, force: true });
});

async function comAba(opcoes, usar) {
    const aba = await chrome.separador({ base: site.base, ...opcoes });
    try {
        return await usar(aba);
    } finally {
        await aba.fechar();
    }
}

for (const [largura, escuro] of [[375, false], [768, true], [1366, false]]) {
    test(`${largura} px: provisórios com os destaques do painel, pela mesma ordem, e salto 0`, { skip }, () => comAba({ largura, escuro, lista: LISTA }, async (aba) => {
        for (const [pagina, esperados] of [['', DESTAQUES], ['produtos', null]]) {
            await aba.trocar('*produtos.json*', { espera: 1200 });
            await aba.ir(pagina);
            await aba.avaliar('document.fonts.ready.then(() => 1)');
            assert.equal(await aba.avaliar('document.querySelectorAll("[data-add-cart]").length'), 0, 'mediu antes de os produtos chegarem');
            const antes = await aba.avaliar(`({ ids: ${ids('data-provisorio')}, altura: document.documentElement.scrollHeight })`);
            await aba.avaliar(`document.querySelector('.zona-produtos').scrollIntoView({ block: 'end', behavior: 'instant' })`);
            assert.ok(await aba.ate('document.querySelector("[data-add-cart]")'));
            await esperar(500);
            const depois = await aba.avaliar(`({ ids: ${ids('data-add-cart')}, altura: document.documentElement.scrollHeight, salto: vigia.salto, errados: vigia.quadros.filter(({ t, contador }) => contador && contador !== '2').length })`);
            assert.deepEqual(antes.ids, depois.ids, `/${pagina}: mesma lista, mesma ordem`);
            if (esperados) assert.deepEqual(depois.ids, esperados);
            else assert.deepEqual([...depois.ids].sort(), [...VISIVEIS].sort());
            assert.equal(depois.altura, antes.altura, `/${pagina}: altura`);
            assert.equal(depois.salto, 0, `/${pagina}: salto`);
            assert.equal(depois.errados, 0, `/${pagina}: contador`);
        }
    }));
}

test('escondidos e mal preenchidos: fora dos ficheiros publicados, do contador, da lista e da pesquisa', { skip }, () => comAba({ lista: LISTA }, async (aba) => {
    const publicado = JSON.parse(await fs.readFile(path.join(site.pasta, 'data/produtos.json'), 'utf8'));
    assert.deepEqual(publicado.map(({ id }) => id), VISIVEIS);
    for (const pagina of ['index.html', 'produtos.html']) {
        const html = await fs.readFile(path.join(site.pasta, pagina), 'utf8');
        assert.doesNotMatch(html, /escondido|sem-preco|"sem-foto"|Código repetido|Charutos/, pagina);
        assert.match(html, /&lt;b&gt;Aspas/, pagina);
    }

    await aba.ir('checkout');
    assert.ok(await aba.ate('document.querySelector("#lista-enviar").getAttribute("href")'));
    assert.equal(await aba.avaliar('document.querySelector("[data-cart-count]").textContent'), '2');
    assert.equal(await aba.avaliar('document.querySelectorAll(".lista-item[data-id]").length'), 1);
    assert.equal(await aba.avaliar('vigia.salto'), 0);

    await aba.tocar('[data-search-toggle]');
    await aba.cdp('Input.insertText', { text: 'produto' });
    assert.ok(await aba.ate('document.querySelector(".search-suggestion")'));
    assert.doesNotMatch(await aba.avaliar('document.querySelector(".search-panel").textContent'), /escondido|sem-preco|sem-foto/);
}));

test('foto em falta: aparece o símbolo da casa, sem mudar a altura do cartão', { skip }, () => comAba({}, async (aba) => {
    await aba.ir('');
    assert.ok(await aba.ate('document.querySelectorAll("[data-add-cart]").length === 6'));
    await aba.avaliar('document.querySelector("[data-add-cart=d4]").scrollIntoView({ block: "center", behavior: "instant" })');
    assert.ok(await aba.ate('document.querySelector("img.sem-foto")?.naturalWidth > 0'));
    const [semFoto, outras] = await aba.avaliar('[document.querySelector("img.sem-foto").offsetHeight, document.querySelector(".produto-card img:not(.sem-foto)").offsetHeight]');
    assert.equal(semFoto, outras);
    assert.equal(await aba.avaliar('document.querySelectorAll("img.sem-foto").length'), 1);
}));
