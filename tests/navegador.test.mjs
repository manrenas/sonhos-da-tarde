// Abre o site num Chrome a sério, como fica publicado (_site), com a rede lenta.
// Sem Chrome instalado, estes testes são saltados.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { after, before, describe } from 'node:test';
import { fileURLToPath } from 'node:url';
import { abrirChrome, esperar, procurarChrome } from './apoio/chrome.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGINAS = ['', 'produtos', 'sobre', 'contacto', 'faq', 'blog', 'galeria', 'checkout', 'depoimentos', 'politica', 'termos', '404'];
const LISTA = [{ id: 'bolo-coco', quantity: 2 }, { id: 'rissois', quantity: 1 }];
const SALTO_MAXIMO = 0.05;
const skip = procurarChrome() ? false : 'Chrome não encontrado';

let pasta;
let servidor;
let chrome;
let base;

before(async () => {
    if (skip) return;
    pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'sonhos-site-'));
    execFileSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', path.join(raiz, 'scripts/juntar-site.mjs'), pasta]);
    servidor = spawn(process.execPath, [path.join(raiz, 'server.js'), pasta], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
    base = await new Promise((resolve) => { servidor.stdout.on('data', (dados) => resolve(`${String(dados).match(/http:\S+/)[0]}/`)); });
    chrome = await abrirChrome();
});

after(async () => {
    await chrome?.fechar();
    servidor?.kill('SIGKILL');
    if (pasta) await fs.rm(pasta, { recursive: true, force: true });
});

// Três larguras ao mesmo tempo, três páginas em cada: acaba depressa sem sobrecarregar o computador.
async function emParalelo(casos, correr) {
    const fila = [...casos];
    await Promise.all(Array.from({ length: 3 }, async () => {
        while (fila.length) await correr(fila.shift());
    }));
}

async function comAba(opcoes, usar) {
    const aba = await chrome.separador({ base, ...opcoes });
    try {
        return await usar(aba);
    } finally {
        await aba.fechar();
    }
}

const contador = 'document.querySelector("[data-cart-count]")';
const lerContador = `(${contador}.offsetWidth ? ${contador}.textContent : "")`;

describe('primeiros segundos de cada página', { concurrency: 3 }, () => {
    for (const [largura, escuro] of [[375, false], [768, true], [1366, false]]) {
        test(`${largura} px${escuro ? ', escuro' : ''}: contador certo em todos os quadros e página sem saltos`, { skip }, async () => {
            const casos = PAGINAS.flatMap((pagina) => [{ pagina, lista: LISTA }, { pagina, lista: [] }]);
            await emParalelo(casos, ({ pagina, lista }) => comAba({ largura, escuro, lista, rede: '4g', cpu: 2 }, async (aba) => {
                const nome = `/${pagina} ${lista.length ? 'com lista' : 'vazia'}`;
                await aba.ir(pagina);
                await esperar(500);
                const { quadros, salto, saltos } = await aba.avaliar('vigia');
                assert.deepEqual(quadros.filter(({ certo }) => !certo), [], `${nome}: contador errado`);
                assert.ok(salto < SALTO_MAXIMO, `${nome}: salto de ${salto} ${JSON.stringify(saltos)}`);
                assert.equal(await aba.avaliar(lerContador), lista.length ? '3' : '', nome);
                assert.equal(await aba.avaliar('document.querySelector(".cart-btn").getAttribute("aria-label")'),
                    `Lista de pedido, ${lista.length ? '3 produtos' : 'vazia'}`, nome);
                assert.equal(await aba.avaliar('[".header .icone", ".logo"].every((s) => [...document.querySelectorAll(s)].some((e) => e.offsetWidth || e.getBoundingClientRect().width))'), true, `${nome}: ícones`);
                assert.deepEqual(aba.erros, [], nome);
            }));
        });
    }
});

test('voltar atrás: contador atualizado, menu fechado', { skip }, () => comAba({}, async (aba) => {
    await aba.ir('');
    await aba.ate('document.querySelector("[data-add-cart]")');
    assert.equal(await aba.avaliar(lerContador), '');
    await aba.tocar('.menu-toggle');
    await esperar(600);
    await aba.tocar('.nav a[href="produtos"]');
    assert.ok(await aba.ate('location.pathname === "/produtos" && document.querySelector("[data-add-cart]")'));
    await aba.avaliar('document.querySelector("[data-add-cart]").click()');
    assert.equal(await aba.avaliar(lerContador), '1');
    await aba.avaliar('history.back()');
    assert.ok(await aba.ate('location.pathname === "/"'));
    assert.ok(await aba.ate(`${lerContador} === "1"`), 'contador depois de voltar');
    assert.equal(await aba.avaliar('document.querySelector(".nav").classList.contains("is-open")'), false);
    assert.equal(await aba.avaliar('document.documentElement.classList.contains("menu-aberto")'), false);
}));

test('o vidro do cabeçalho e do menu desfoca a página', { skip }, () => comAba({}, async (aba) => {
    await aba.ir('');
    // Estas propriedades no .header isolavam o vidro que está lá dentro.
    assert.deepEqual(await aba.avaliar(`(() => {
        const { viewTransitionName, filter, opacity, backdropFilter, maskImage, mixBlendMode } = getComputedStyle(document.querySelector('.header'));
        return [viewTransitionName, filter, opacity, backdropFilter, maskImage, mixBlendMode];
    })()`), ['none', 'none', '1', 'none', 'none', 'normal']);
    assert.match(await aba.avaliar('getComputedStyle(document.querySelector(".nav")).backdropFilter'), /blur/);
}));

test('o que se escreve antes de os produtos chegarem não se perde', { skip }, () => comAba({}, async (aba) => {
    await aba.cdp('Network.setBlockedURLs', { urls: ['*produtos.json*'] });
    await aba.ir('produtos?q=bolo');
    assert.equal(await aba.avaliar('document.querySelector("[data-catalogo-input]").value'), 'bolo');
    await aba.ate('document.querySelector(".aviso:not([hidden])")');
    await aba.avaliar('document.querySelector("[data-catalogo-input]").value = "rissol"');
    await aba.cdp('Network.setBlockedURLs', { urls: [] });
    await aba.avaliar('document.querySelector(".aviso button").focus()');
    await aba.tocar('.aviso button');
    assert.ok(await aba.ate('document.querySelectorAll("[data-add-cart]").length === 1'));
    assert.equal(await aba.avaliar('document.querySelector("[data-catalogo-input]").value'), 'rissol');
    assert.equal(await aba.avaliar('document.activeElement === document.body'), false);
}));

test('dois separadores mostram o mesmo número', { skip }, () => comAba({}, async (um) => {
    await um.ir('produtos');
    await um.ate('document.querySelector("[data-add-cart]")');
    await comAba({ contexto: um.contexto }, async (dois) => {
        await dois.ir('sobre');
        await um.avaliar('document.querySelector("[data-add-cart]").click()');
        assert.ok(await dois.ate(`${lerContador} === "1"`));
    });
}));

test('com o armazenamento bloqueado, o site continua a funcionar', { skip }, () => comAba({
    antes: 'Object.defineProperty(window, "localStorage", { get() { throw new DOMException("bloqueado", "SecurityError"); } });'
}, async (aba) => {
    for (const pagina of ['', 'produtos', 'checkout']) {
        await aba.ir(pagina);
        await esperar(300);
        assert.equal(await aba.avaliar(lerContador), '');
    }
    await aba.ir('produtos');
    await aba.ate('document.querySelector("[data-add-cart]")');
    await aba.avaliar('document.querySelector("[data-add-cart]").click(); document.querySelector("[data-theme-toggle]").click()');
    assert.match(await aba.avaliar('document.querySelector("[data-add-cart]").textContent'), /bloqueada/);
    assert.equal(await aba.avaliar('document.documentElement.classList.contains("dark-mode")'), true);
    assert.deepEqual(aba.erros, []);
}));

test('sem produtos: mensagem clara, "Tentar de novo" e lupa a responder', { skip }, () => comAba({ lista: LISTA }, async (aba) => {
    await aba.cdp('Network.setBlockedURLs', { urls: ['*produtos.json*'] });
    for (const pagina of ['', 'produtos', 'checkout']) {
        await aba.ir(pagina);
        assert.ok(await aba.ate('document.querySelector(".aviso:not([hidden]) button")'), `/${pagina}: aviso`);
    }
    await aba.ir('');
    await aba.ate('document.querySelector(".aviso:not([hidden])")');
    await aba.tocar('[data-search-toggle]');
    assert.ok(await aba.ate('document.querySelector("[data-search-retry]").offsetWidth > 0'));
    await aba.cdp('Network.setBlockedURLs', { urls: [] });
    await aba.tocar('[data-search-retry]');
    assert.ok(await aba.ate('document.querySelectorAll("[data-add-cart]").length === 3 && !document.querySelector(".aviso").offsetWidth'));
    await aba.avaliar('(() => { const i = document.querySelector("[data-search-input]"); i.value = "rissol"; i.dispatchEvent(new Event("input")); })()');
    assert.equal(await aba.avaliar('document.querySelectorAll("[role=option]").length'), 1);
}));
