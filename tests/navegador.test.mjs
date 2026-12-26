// Abre o site num Chrome a sério, como fica publicado (_site), com a rede lenta.
// Sem Chrome instalado, estes testes são saltados.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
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

const quantos = 'document.querySelectorAll("[data-add-cart]").length';
const avisoVisivel = 'Boolean(document.querySelector("[data-aviso]:not([hidden])"))';

describe('rede má', { concurrency: 3 }, () => {
    for (const largura of [375, 768, 1366]) {
        test(`${largura} px: o rodapé e a altura não mudam quando os produtos chegam`, { skip }, () => comAba({ largura }, async (aba) => {
            for (const pagina of ['produtos', '']) {
                await aba.trocar('*produtos.json*', { espera: 1500 });
                await aba.ir(pagina);
                await aba.avaliar('document.fonts.ready.then(() => 1)');
                const antes = await aba.avaliar('scrollTo(0, 1e6); document.documentElement.scrollHeight');
                assert.equal(await aba.avaliar(quantos), 0, 'mediu antes de os produtos chegarem');
                assert.ok(await aba.ate(`${quantos} > 0`));
                await esperar(300);
                assert.equal(await aba.avaliar('document.documentElement.scrollHeight'), antes, `/${pagina}`);
                assert.ok(await aba.avaliar('vigia.salto') < SALTO_MAXIMO, `/${pagina}`);
            }
        }));
    }

    test('o aviso aparece à vista, a meio da página, sem mudar nada de sítio', { skip }, () => comAba({}, async (aba) => {
        await aba.trocar('*produtos.json*', { espera: 1200, estado: 500 });
        await aba.ir('produtos');
        await aba.avaliar('scrollTo(0, 3000)');
        assert.ok(await aba.ate(avisoVisivel));
        await esperar(200);
        const { y, topo, salto } = await aba.avaliar('({ y: scrollY, topo: document.querySelector("[data-aviso]").getBoundingClientRect().top, salto: vigia.salto })');
        assert.equal(y, 3000);
        assert.ok(topo > 60 && topo < 600, `aviso a ${topo}`);
        assert.ok(salto < SALTO_MAXIMO);
    }));

    for (const [nome, regra] of [['null', { corpo: 'null' }], ['{}', { corpo: '{}' }], ['cortado', { corpo: '[{"id":' }]]) {
        test(`produtos.json com conteúdo ${nome}: aviso, e "Tentar de novo" recupera`, { skip }, () => comAba({}, async (aba) => {
            await aba.trocar('*produtos.json*', regra);
            await aba.ir('produtos');
            assert.ok(await aba.ate(avisoVisivel));
            await aba.trocar('*produtos.json*', null);
            await aba.tocar('[data-aviso] button');
            assert.ok(await aba.ate(`${quantos} === 28 && !${avisoVisivel}`));
        }));
    }

    test('sinonimos.json encravado não impede os produtos', { skip }, () => comAba({}, async (aba) => {
        await aba.trocar('*sinonimos.json*', { pendurar: true });
        await aba.ir('produtos', 1500);
        assert.ok(await aba.ate(`${quantos} === 28`, 3000));
    }));

    test('main.js não chega: aviso e links do menu à vista', { skip }, () => comAba({ lista: LISTA }, async (aba) => {
        await aba.trocar('*main.js*', { estado: 404 });
        for (const pagina of ['', 'produtos', 'checkout']) {
            await aba.ir(pagina);
            assert.ok(await aba.ate(avisoVisivel), `/${pagina}`);
            assert.ok(await aba.avaliar('document.querySelector(".nav a").offsetHeight > 0 && getComputedStyle(document.querySelector(".nav")).visibility === "visible"'));
            assert.equal(await aba.avaliar(lerContador), '3');
        }
    }));

    test('toques antes do JavaScript: o menu abre quando ele chega', { skip }, () => comAba({}, async (aba) => {
        await aba.trocar('*main.js*', { espera: 1500 });
        const carregou = aba.ir('sobre');
        assert.ok(await aba.ate('location.pathname === "/sobre" && document.querySelector("footer")'));
        await aba.tocar('.menu-toggle');
        assert.equal(await aba.avaliar('document.querySelector(".nav").classList.contains("is-open")'), false);
        await carregou;
        assert.ok(await aba.ate('document.querySelector(".nav").classList.contains("is-open")'));
    }));
});

test('recarregar não desliza a página; ?q= e #produto- chegam logo ao sítio', { skip }, () => comAba({}, async (aba) => {
    await aba.trocar('*produtos.json*', { espera: 800 });
    for (const [pagina, seletor] of [['produtos?q=bolo', '[data-catalogo]'], ['produtos#produto-rissois', '[data-provisorio="rissois"]']]) {
        await aba.ir('sobre');
        await aba.ir(pagina);
        const antes = await aba.avaliar(`document.querySelector('${seletor}').getBoundingClientRect().top`);
        assert.ok(antes > 60 && antes < 700, `${pagina}: ${antes}`);
        const y = await aba.avaliar('scrollY');
        await aba.ate(`${quantos} > 0`);
        assert.ok(Math.abs(await aba.avaliar('scrollY') - y) < 3, pagina);
    }
    await aba.trocar('*', null);
    await aba.ir('produtos');
    await aba.ate(`${quantos} > 0`);
    await aba.avaliar('scrollTo(0, 1800)');
    await esperar(300);
    await aba.cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'window.ys = new Set(); (function f() { if (document.body) ys.add(Math.round(scrollY)); requestAnimationFrame(f); })();' });
    await aba.cdp('Page.reload');
    await esperar(1500);
    const ys = await aba.avaliar('[...ys]');
    assert.ok(ys.length <= 2 && ys.at(-1) === 1800, `posições: ${ys}`);
}));

test('lista: o toque logo a seguir a escrever uma quantidade conta', { skip }, () => comAba({ lista: LISTA }, async (aba) => {
    await aba.ir('checkout');
    assert.ok(await aba.ate('document.querySelector("#lista-enviar").getAttribute("href")'));
    const escrever = async (id, valor) => {
        await aba.tocar(`input[data-id="${id}"]`);
        await aba.avaliar('document.activeElement.select()');
        await aba.cdp('Input.insertText', { text: String(valor) });
    };
    await escrever('bolo-coco', 5);
    await aba.tocar('[data-acao="mais"][data-id="bolo-coco"]');
    assert.equal(await aba.avaliar(lerContador), '7');
    await escrever('bolo-coco', 4);
    await aba.tocar('[data-acao="remover"][data-id="rissois"]');
    assert.equal(await aba.avaliar(lerContador), '4');
    assert.match(await aba.avaliar('decodeURIComponent(document.querySelector("#lista-enviar").href)'), /4 x Bolo de Coco: 100\.000 Kz\n\n\*Total: 100\.000 Kz/);
}));

test('produtos que já não existem não contam', { skip }, () => comAba({ antes: 'localStorage.setItem("sonhos-cart", JSON.stringify([{ id: "apagado", quantity: 4 }, { id: "rissois", quantity: 1 }]));' }, async (aba) => {
    await aba.ir('sobre');
    assert.equal(await aba.avaliar(lerContador), '1');
}));

test('a troca de página tem sempre transição, e nenhuma com "reduzir movimento"', { skip }, async () => {
    for (const reduzir of [false, true]) {
        await comAba({ largura: 1366, reduzir, rede: '4g', cpu: 2, antes: "addEventListener('pagereveal', (evento) => { window.transicao = Boolean(evento.viewTransition); });" }, async (aba) => {
            await aba.ir('politica');
            for (const pagina of ['sobre', 'faq', 'galeria', 'faq', 'sobre']) {
                await aba.tocar(`.nav a[href="${pagina}"]`);
                assert.ok(await aba.ate(`location.pathname === '/${pagina}' && window.transicao !== undefined && document.querySelector('footer')`, 15000), pagina);
                assert.equal(await aba.avaliar('window.transicao'), !reduzir, pagina);
            }
            assert.deepEqual(aba.erros, []);
        });
    }
});

test('um toque durante a transição não se perde', { skip }, () => comAba({
    largura: 1366,
    antes: `addEventListener('pagereveal', ({ viewTransition }) => viewTransition?.ready.then(() => {
        document.getAnimations().forEach((animacao) => { animacao.playbackRate = 0.05; });
        window.aTrocar = true;
    }));`
}, async (aba) => {
    await aba.ir('');
    for (const [de, para] of [['sobre', 'faq'], ['sobre', 'galeria'], ['faq', 'produtos']]) {
        await aba.avaliar(`document.querySelector('.nav a[href="${de}"]').click()`);
        assert.ok(await aba.ate(`location.pathname === '/${de}' && window.aTrocar && document.querySelector('.nav a')`), de);
        assert.equal(await aba.avaliar('document.elementFromPoint(683, 40) === document.documentElement'), true, 'a animação tapa a página');
        await aba.tocar(`.nav a[href="${para}"]`);
        assert.ok(await aba.ate(`location.pathname === '/${para}' && document.readyState === 'complete'`), para);
    }
}));

test('telemóvel: o botão do menu, tocado durante a transição, abre o menu e ele fica aberto', { skip }, () => comAba({
    antes: `addEventListener('pagereveal', ({ viewTransition }) => viewTransition?.ready.then(() => {
        document.getAnimations().forEach((animacao) => { animacao.playbackRate = 0.05; });
        window.aTrocar = true;
    }));`
}, async (aba) => {
    await aba.ir('politica');
    // Sem a primeira página desenhada, o navegador não tem o que animar e faz a troca normal.
    assert.ok(await aba.ate('performance.getEntriesByType("paint").length'));
    await esperar(100);
    for (const pagina of ['sobre', 'faq', 'termos']) {
        await aba.avaliar(`location.href = '${pagina}'`);
        assert.ok(await aba.ate(`location.pathname === '/${pagina}' && window.aTrocar && document.readyState === 'complete'`),
            `${pagina}: ${JSON.stringify(await aba.avaliar('[location.pathname, window.aTrocar, document.readyState]'))}`);
        await aba.tocar('.menu-toggle');
        await esperar(300);
        assert.equal(await aba.avaliar('document.querySelector(".nav").classList.contains("is-open")'), true, pagina);
    }
}));

test('lupa com o telemóvel deitado: o painel cabe no ecrã e chega-se ao último resultado', { skip }, () => comAba({ largura: 800, altura: 375 }, async (aba) => {
    await aba.ir('');
    await aba.tocar('[data-search-toggle]');
    await aba.cdp('Input.insertText', { text: 'bolo' });
    assert.ok(await aba.ate('document.querySelectorAll(".search-suggestion").length > 3'));
    await esperar(400);
    const { fundo, ultimo } = await aba.avaliar(`(() => {
        const painel = document.querySelector('.search-panel');
        const fundo = painel.getBoundingClientRect().bottom;
        const ultimo = [...painel.querySelectorAll('.search-suggestion')].at(-1);
        ultimo.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        const { left, width, top, height, bottom } = ultimo.getBoundingClientRect();
        return { fundo, ultimo: bottom <= innerHeight && ultimo.contains(document.elementFromPoint(left + width / 2, top + height / 2)) };
    })()`);
    assert.ok(fundo <= 375, `o painel acaba a ${fundo}`);
    assert.equal(ultimo, true);

    // Com as setas, a opção escolhida fica sempre à vista.
    const quantas = await aba.avaliar('document.querySelector(".search-panel").scrollTop = 0; document.querySelectorAll(".search-suggestion").length');
    for (let i = 0; i < quantas; i += 1) {
        await aba.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
    }
    assert.ok(await aba.avaliar(`(() => {
        const painel = document.querySelector('.search-panel').getBoundingClientRect();
        const opcao = [...document.querySelectorAll('.search-suggestion')].at(-1);
        return opcao.getAttribute('aria-selected') === 'true' && opcao.getBoundingClientRect().bottom <= painel.bottom + 1;
    })()`));
}));

test('armazenamento cheio: a lista avisa e mostra o que está mesmo guardado', { skip }, () => comAba({ lista: LISTA }, async (aba) => {
    const encher = `Storage.prototype.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError'); }`;
    await aba.ir('checkout');
    assert.ok(await aba.ate('document.querySelector("#lista-enviar").getAttribute("href")'));
    const ligacao = await aba.avaliar('document.querySelector("#lista-enviar").href');
    assert.equal(await aba.avaliar('document.querySelector("#lista-bloqueada").offsetHeight'), 0);
    await aba.avaliar(encher);
    await aba.tocar('input[data-id="bolo-coco"]');
    await aba.avaliar('document.activeElement.select()');
    await aba.cdp('Input.insertText', { text: '7' });
    await aba.avaliar('document.activeElement.blur()');
    assert.equal(await aba.avaliar('document.querySelector(\'input[data-id="bolo-coco"]\').value'), '2');
    assert.ok(await aba.avaliar('document.querySelector("#lista-bloqueada").offsetHeight > 0'));
    assert.equal(await aba.avaliar('document.querySelector("#lista-enviar").href'), ligacao);
    assert.equal(await aba.avaliar(lerContador), '3');

    await aba.ir('produtos');
    assert.ok(await aba.ate('document.querySelector("[data-add-cart]")'));
    await aba.avaliar(encher);
    await aba.tocar('[data-add-cart]');
    assert.match(await aba.avaliar('document.querySelector("[data-add-cart]").textContent'), /bloqueada/);
    assert.equal(await aba.avaliar(lerContador), '3');
}));

test('topos: linha dourada à mesma altura, desenho longe do texto, nada fora do ecrã e h2 abaixo do h1', { skip }, () => emParalelo([360, 390, 768, 1100, 1366, 1920], (largura) => comAba({ largura }, async (aba) => {
    const alturas = {};
    for (const pagina of PAGINAS.filter(Boolean)) {
        await aba.ir(pagina === '404' ? 'nao-existe' : pagina);
        const { linhas, altura, distancia, sobra, escondido, h1, h2 } = await aba.avaliar(`(() => {
            const topo = document.querySelector('.page-hero');
            const texto = ['.mini-title', 'h1', 'p'].map((seletor) => {
                const intervalo = document.createRange();
                intervalo.selectNodeContents(topo.querySelector(seletor));
                return [...intervalo.getClientRects()];
            });
            const contar = (partes) => new Set(partes.map(({ top }) => Math.round(top))).size;
            const desenho = [...topo.querySelectorAll('.balcao :is(path, rect, circle)')].map((forma) => forma.getBoundingClientRect());
            return {
                linhas: texto.map(contar).join('+'),
                altura: topo.getBoundingClientRect().bottom,
                distancia: Math.min(...desenho.flatMap((a) => texto.flat().map((b) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom)))),
                sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                escondido: topo.querySelector('.balcao').getAttribute('aria-hidden'),
                h1: parseFloat(getComputedStyle(topo.querySelector('h1')).fontSize),
                h2: Math.max(0, ...[...document.querySelectorAll('main h2')].map((titulo) => parseFloat(getComputedStyle(titulo).fontSize)))
            };
        })()`);
        const chave = largura >= 1100 ? 'todas' : linhas;
        alturas[chave] ??= altura;
        assert.ok(Math.abs(altura - alturas[chave]) < 0.1, `${pagina} a ${largura}: linha a ${altura}, nas outras a ${alturas[chave]}`);
        assert.ok(distancia >= 16, `${pagina} a ${largura}: desenho a ${distancia} px do texto`);
        assert.ok(sobra <= 0, `${pagina} a ${largura}: deslocamento horizontal`);
        assert.equal(escondido, 'true');
        assert.ok(h2 <= 38.4 && h2 <= h1 * 0.86, `${pagina} a ${largura}: h2 de ${h2} px para um h1 de ${h1} px`);
    }
})));

// A ligação pode parar a meio do HTML: a página só aparece com o conteúdo completo, até ao rodapé.
test('se o HTML chegar cortado a meio, nada desliza', { skip }, async () => {
    const servidor = createServer(async (pedido, resposta) => {
        const { pathname, searchParams } = new URL(pedido.url, 'http://local');
        const original = await fetch(new URL(pathname, base));
        resposta.writeHead(original.status, { 'content-type': original.headers.get('content-type') });
        const corte = searchParams.get('corte');
        if (!corte) return resposta.end(Buffer.from(await original.arrayBuffer()));
        const html = await original.text();
        if (!html.includes(corte, html.indexOf('<main'))) return resposta.end(html);
        const onde = html.indexOf(corte, html.indexOf('<main')) + corte.length;
        resposta.write(html.slice(0, onde));
        await esperar(300);
        return resposta.end(html.slice(onde));
    });
    await new Promise((resolve) => { servidor.listen(0, resolve); });
    try {
        await emParalelo([375, 768, 1366], (largura) => comAba({ largura, base: `http://localhost:${servidor.address().port}/` }, async (aba) => {
            for (const pagina of ['', 'sobre', 'politica', 'nao-existe']) {
                for (const corte of ['</h1>', '</svg>', '</section>', '</h2>']) {
                    await aba.ir(`${pagina}?corte=${encodeURIComponent(corte)}`);
                    await esperar(150);
                    assert.equal(await aba.avaliar('vigia.salto'), 0, `${pagina} a ${largura}, cortada em ${corte}`);
                }
            }
        }));
    } finally {
        servidor.closeAllConnections();
        servidor.close();
    }
});
