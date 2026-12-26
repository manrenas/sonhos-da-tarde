// Carregado no <head>, sem "defer": tudo o que tem de estar certo no primeiro desenho.
(function () {
    var raiz = document.documentElement;
    var escuroNoSistema = window.matchMedia('(prefers-color-scheme: dark)');

    // O navegador pode bloquear o armazenamento: nesse caso, age-se como se estivesse vazio.
    function ler(chave) {
        try {
            return localStorage.getItem(chave);
        } catch (erro) {
            return null;
        }
    }

    function aplicarTema() {
        var guardado = ler('sonhos-theme');
        raiz.classList.toggle('dark-mode', guardado ? guardado === 'dark' : escuroNoSistema.matches);
    }

    // Ids dos produtos que existem, postos aqui por scripts/juntar-site.mjs (null no computador).
    var EXISTENTES = null;

    // [{ id, quantity }], sem entradas estragadas nem produtos que já não existem.
    // As quantidades são inteiras, de 1 a 999.
    function lerLista() {
        var itens = [];

        try {
            itens = JSON.parse(ler('sonhos-cart') || '[]');
        } catch (erro) {
            // Conteúdo estragado: lista vazia.
        }

        return (Array.isArray(itens) ? itens : []).filter(function (item) {
            return item && item.id && isFinite(item.quantity) && Number(item.quantity) >= 1
                && (!EXISTENTES || EXISTENTES.indexOf(String(item.id)) >= 0);
        }).map(function (item) {
            return { id: String(item.id), quantity: Math.min(999, Math.floor(Number(item.quantity))) };
        });
    }

    function contar() {
        var contador = document.querySelector('[data-cart-count]');

        if (!contador) {
            return;
        }

        var total = lerLista().reduce(function (soma, item) { return soma + item.quantity; }, 0);
        contador.textContent = total || '';
        contador.hidden = !total;
        contador.parentElement.setAttribute('aria-label', 'Lista de pedido, '
            + (total ? total + (total === 1 ? ' produto' : ' produtos') : 'vazia'));
    }

    // Toques dados antes de js/main.js estar pronto: main.js repete-os, uma vez por botão.
    var toques = [];

    function guardarToque(evento) {
        var botao = evento.target.closest && evento.target.closest('button[type="button"], .prev, .next, .faq-question');

        if (botao) {
            toques = toques.filter(function (outro) { return outro !== botao; }).concat(botao);
        }
    }

    // js/main.js não chegou: mostra os links do menu, como sem JavaScript, e o aviso no lugar dos produtos.
    function falhou() {
        var aviso = document.querySelector('[data-aviso]');
        raiz.classList.remove('js');
        raiz.classList.add('falhou');

        if (aviso) {
            aviso.hidden = false;
            aviso.querySelector('button').onclick = function () { location.reload(); };
        }
    }

    // Mesmo antes de a página aparecer e durante a transição, o navegador não entrega os toques a nenhum botão.
    // Os do cabeçalho, igual em todas as páginas, guardam-se e seguem assim que ele deixa. Os outros não:
    // o cliente ainda podia estar a ver a página anterior.
    var tapada = 'onpagereveal' in window;
    var transicao = null;
    var acabou = null;
    var toque = null;

    function entregar() {
        var clique = toque;
        var alvo = clique && document.elementFromPoint(clique.clientX, clique.clientY);
        toque = null;

        if (alvo && alvo.closest('.header')) {
            alvo.dispatchEvent(new MouseEvent('click', {
                bubbles: true, cancelable: true, view: window, clientX: clique.clientX, clientY: clique.clientY,
                ctrlKey: clique.ctrlKey, metaKey: clique.metaKey, shiftKey: clique.shiftKey
            }));
        }
    }

    window.addEventListener('pointerdown', function () {
        if (tapada && transicao) {
            transicao.skipTransition();
        }
    }, true);

    window.addEventListener('click', function (clique) {
        if (tapada && clique.isTrusted && clique.target === raiz) {
            clique.stopImmediatePropagation(); // senão contava como um toque fora do menu e fechava-o
            toque = clique;

            if (acabou) {
                acabou.then(entregar);
            }
        }
    }, true);

    window.addEventListener('pagereveal', function (evento) {
        transicao = evento.viewTransition;
        acabou = transicao ? transicao.finished.catch(function () {}) : new Promise(requestAnimationFrame);

        if (transicao) {
            transicao.ready.catch(function () {}); // cancelada pelo navegador: a troca é a normal

            if (toque) {
                transicao.skipTransition();
            }
        }

        acabou.then(function () {
            transicao = null;
            entregar();
            setTimeout(function () { tapada = false; }, 500); // o dedo pode ainda não ter levantado
        });
    });

    var relogio = setTimeout(falhou, 12000);

    window.addEventListener('error', function (evento) {
        if (evento.target.src && /\/js\/main\.js/.test(evento.target.src)) {
            falhou();
        }
    }, true);

    // Em Produtos: vai logo para os resultados (?q=) ou para o produto (#produto-...), já com os provisórios.
    // Ao voltar atrás ou recarregar, é o navegador que repõe a posição.
    function irParaOPedido() {
        var alvo = null;

        try {
            if (location.hash.indexOf('#produto-') === 0) {
                alvo = document.querySelector('[data-provisorio="' + CSS.escape(decodeURIComponent(location.hash.slice(9))) + '"]');
            } else if (/[?&](q|categoria)=[^&]/.test(location.search)) {
                alvo = document.querySelector('[data-catalogo]');
            }
        } catch (erro) {
            // Endereço malformado: fica no topo.
        }

        if (alvo && chegouAgora()) {
            alvo.scrollIntoView({ block: alvo.dataset.provisorio ? 'center' : 'start' });
        }
    }

    function chegouAgora() {
        var entrada = performance.getEntriesByType('navigation')[0];
        return !entrada || entrada.type === 'navigate';
    }

    document.addEventListener('click', guardarToque, true);

    window.sonhos = {
        aplicarTema: aplicarTema,
        lerLista: lerLista,
        contar: contar,
        irParaOPedido: irParaOPedido,
        chegouAgora: chegouAgora,
        pronto: function () {
            clearTimeout(relogio);

            if (raiz.classList.contains('falhou')) { // chegou, mas muito tarde
                raiz.classList.replace('falhou', 'js');
                document.querySelectorAll('[data-aviso]').forEach(function (aviso) {
                    aviso.hidden = true;
                    aviso.querySelector('button').onclick = null;
                });
            }

            document.removeEventListener('click', guardarToque, true);
            toques.splice(0).forEach(function (botao) { botao.click(); });
        }
    };

    raiz.classList.add('js');
    aplicarTema();
    escuroNoSistema.addEventListener('change', aplicarTema);

    // O iPhone só mostra o estado "pressionado" se houver um destes.
    document.addEventListener('touchstart', function () {}, { passive: true });
})();
