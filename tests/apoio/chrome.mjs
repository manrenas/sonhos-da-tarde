// Controla um Chrome sem janela pelo protocolo de depuração, sem dependências.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const esperar = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export const REDES = {
    '4g': { latency: 300, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 },
    '3g': { latency: 600, downloadThroughput: 700e3 / 8, uploadThroughput: 256e3 / 8 }
};

export function procurarChrome() {
    return [process.env.CHROME, 'google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser']
        .filter(Boolean)
        .find((nome) => !spawnSync(nome, ['--version'], { stdio: 'ignore' }).error);
}

// Corre dentro da página, antes de tudo: regista o que se vê em cada quadro.
function vigiar() {
    window.vigia = { quadros: [], salto: 0, saltos: [] };
    const lista = () => {
        try {
            return JSON.parse(localStorage.getItem('sonhos-cart') || '[]').reduce((soma, item) => soma + item.quantity, 0);
        } catch {
            return 0;
        }
    };
    const quadro = () => {
        const contador = document.querySelector('[data-cart-count]');
        const visivel = Boolean(contador?.offsetWidth);
        const estado = {
            t: Math.round(performance.now()),
            contador: visivel ? contador.textContent.trim() : '',
            // Só depois de o cabeçalho existir por inteiro é que o contador tem de estar certo.
            certo: !document.querySelector('.nav') || (visivel ? contador.textContent.trim() : '') === (lista() ? String(lista()) : '')
        };
        const anterior = window.vigia.quadros.at(-1);
        if (!anterior || anterior.contador !== estado.contador || anterior.certo !== estado.certo) {
            window.vigia.quadros.push(estado);
        }
        requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
    new PerformanceObserver((entradas) => entradas.getEntries().forEach((entrada) => {
        if (!entrada.hadRecentInput) {
            window.vigia.salto += entrada.value;
            window.vigia.saltos.push({
                t: Math.round(entrada.startTime),
                v: Number(entrada.value.toFixed(4)),
                de: entrada.sources.map(({ node }) => (node?.className || node?.parentElement?.className || node?.nodeName || '?')).join(', ').slice(0, 120)
            });
        }
    })).observe({ type: 'layout-shift', buffered: true });
}

export async function abrirChrome({ argumentos = [] } = {}) {
    const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'sonhos-chrome-'));
    const processo = spawn(procurarChrome(), [
        '--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', `--user-data-dir=${pasta}`, ...argumentos, 'about:blank'
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    const endereco = await new Promise((resolve, reject) => {
        let texto = '';
        processo.once('error', reject);
        processo.once('exit', () => reject(new Error(`O Chrome fechou: ${texto.slice(-300)}`)));
        processo.stderr.on('data', (dados) => {
            texto += dados;
            const [, url] = texto.match(/listening on (ws:\S+)/) || [];
            if (url) resolve(url);
        });
    });
    const socket = new WebSocket(endereco);
    await new Promise((resolve) => { socket.onopen = resolve; });

    const pendentes = new Map();
    const ouvintes = new Map();
    let numero = 0;
    socket.onmessage = ({ data }) => {
        const mensagem = JSON.parse(data);
        if (!mensagem.id) {
            ouvintes.get(mensagem.sessionId)?.(mensagem);
            return;
        }
        const { resolve, reject } = pendentes.get(mensagem.id);
        pendentes.delete(mensagem.id);
        if (mensagem.error) reject(new Error(mensagem.error.message));
        else resolve(mensagem.result);
    };
    const enviar = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => {
        numero += 1;
        pendentes.set(numero, { resolve, reject });
        socket.send(JSON.stringify({ id: numero, method, params, sessionId }));
    });

    async function separador({ largura = 375, altura = largura < 700 ? 800 : 768, rede, cpu = 1, escuro = false, reduzir = false, lista = [], base, contexto, antes = '' }) {
        const browserContextId = contexto ?? (await enviar('Target.createBrowserContext')).browserContextId;
        const { targetId } = await enviar('Target.createTarget', { url: 'about:blank', browserContextId });
        const { sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true });
        const cdp = (metodo, params) => enviar(metodo, params, sessionId);
        const aba = { erros: [], pedidos: [], quadros: [], contexto: browserContextId, cdp };
        const espera = {};

        // Pedidos lentos, falhados ou trocados: { espera, estado, corpo, falhar, pendurar }.
        let regra;
        const responder = async ({ requestId }) => {
            const { espera: ms = 0, estado = 200, corpo, falhar, pendurar } = regra;
            if (pendurar) return;
            await esperar(ms);
            const [metodo, params] = falhar
                ? ['Fetch.failRequest', { errorReason: 'ConnectionFailed' }]
                : corpo === undefined && estado === 200
                    ? ['Fetch.continueRequest', {}]
                    : ['Fetch.fulfillRequest', { responseCode: estado, body: Buffer.from(corpo ?? '').toString('base64') }];
            await cdp(metodo, { requestId, ...params }).catch(() => {});
        };
        aba.trocar = async (padrao, novaRegra) => {
            regra = novaRegra;
            await (regra ? cdp('Fetch.enable', { patterns: [{ urlPattern: padrao }] }) : cdp('Fetch.disable'));
        };

        ouvintes.set(sessionId, ({ method, params }) => {
            if (method === 'Runtime.exceptionThrown') aba.erros.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
            if (method === 'Runtime.consoleAPICalled' && params.type === 'error') aba.erros.push(params.args.map((a) => a.value ?? a.description).join(' '));
            if (method === 'Network.requestWillBeSent' && params.request.url.startsWith(base)) aba.pedidos.push(params.request.url.slice(base.length));
            if (method === 'Fetch.requestPaused') responder(params);
            if (method === 'Page.loadEventFired') espera.load?.();
            if (method === 'Page.screencastFrame') {
                aba.quadros.push({ t: params.metadata.timestamp, data: params.data });
                cdp('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
            }
        });
        aba.avaliar = async (expressao) => {
            const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression: expressao, awaitPromise: true, returnByValue: true });
            if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
            return result.value;
        };
        aba.ir = async (endereco, limite = 20000) => {
            const carregou = new Promise((resolve) => { espera.load = resolve; });
            await cdp('Page.navigate', { url: base + endereco });
            let relogio;
            await Promise.race([carregou, new Promise((resolve) => { relogio = setTimeout(resolve, limite); })]);
            clearTimeout(relogio);
        };
        aba.ate = async (expressao, limite = 8000) => {
            for (const fim = Date.now() + limite; Date.now() < fim;) {
                if (await aba.avaliar(expressao).catch(() => false)) return true;
                await esperar(40);
            }
            return false;
        };
        aba.tecla = async (key, windowsVirtualKeyCode = 0) => {
            await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, windowsVirtualKeyCode });
            await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode });
        };
        aba.tocar = async (seletor) => {
            const { x, y } = await aba.avaliar(`(() => { const e = document.querySelector(${JSON.stringify(seletor)}); let r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); r = e.getBoundingClientRect(); } return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
            for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
        };
        aba.fechar = () => enviar('Target.closeTarget', { targetId });

        await Promise.all(['Page', 'Runtime', 'Network'].map((dominio) => cdp(`${dominio}.enable`)));
        await cdp('Network.setBlockedURLs', { urls: ['*googletagmanager.com*', '*cloudflareinsights.com*', '*google.com/maps*'] });
        await cdp('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: largura < 700 });
        await cdp('Emulation.setEmulatedMedia', { features: [
            { name: 'prefers-color-scheme', value: escuro ? 'dark' : 'light' },
            { name: 'prefers-reduced-motion', value: reduzir ? 'reduce' : 'no-preference' }
        ] });
        if (rede) await cdp('Network.emulateNetworkConditions', { offline: false, ...REDES[rede] });
        if (cpu > 1) await cdp('Emulation.setCPUThrottlingRate', { rate: cpu });
        await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
            ${antes}
            try { if (${lista.length} && !localStorage.getItem('sonhos-cart')) localStorage.setItem('sonhos-cart', ${JSON.stringify(JSON.stringify(lista))}); } catch {}
            (${vigiar})();
        ` });
        return aba;
    }

    return {
        separador,
        async fechar() {
            const fechou = new Promise((resolve) => { processo.once('exit', resolve); });
            await enviar('Browser.close').catch(() => {});
            await Promise.race([fechou, esperar(3000)]);
            processo.kill('SIGKILL');
            await fs.rm(pasta, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
        }
    };
}
