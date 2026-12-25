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

    // [{ id, quantity }], sem entradas estragadas. As quantidades são inteiras, de 1 a 999.
    function lerLista() {
        var itens = [];

        try {
            itens = JSON.parse(ler('sonhos-cart') || '[]');
        } catch (erro) {
            // Conteúdo estragado: lista vazia.
        }

        return (Array.isArray(itens) ? itens : []).filter(function (item) {
            return item && item.id && isFinite(item.quantity) && Number(item.quantity) >= 1;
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

        if (botao && toques.indexOf(botao) < 0) {
            toques.push(botao);
        }
    }

    document.addEventListener('click', guardarToque, true);

    window.sonhos = {
        aplicarTema: aplicarTema,
        lerLista: lerLista,
        contar: contar,
        pronto: function () {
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
