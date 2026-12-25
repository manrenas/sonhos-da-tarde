import { produtoPorId, produtosEmDestaque } from '../data/produtos.js';
import { escapeHtml } from './html.js';
import { productCard } from './products.js';
import { normalize } from './search.js';
import { linkWhatsApp } from './whatsapp.js';

const PREFIXO = '#produto-';

export function categoriasDe(produtos) {
    return [...new Set(produtos.map((produto) => produto.categoria))]
        .map((nome) => ({ nome, slug: normalize(nome).replace(/ /g, '-') }));
}

function grelha(produtos) {
    return `<div class="produtos-grid produtos-grid-catalogo">${produtos
        .map((produto) => productCard(produto, { catalogo: true }))
        .join('')}</div>`;
}

export function semResultadosHtml(consulta, { categoria = '', noutras = 0, sugestoes = [] } = {}) {
    const mensagem = `Olá! Procurei “${consulta}” no site e não encontrei. Fazem por encomenda?`;
    const verTodas = noutras
        ? `<button class="btn btn-outline-dark" type="button" data-todas-categorias>Ver ${noutras} noutras categorias</button>`
        : '';

    return `
        <div class="sem-resultados">
            <h2>Não encontrámos “${escapeHtml(consulta)}”${categoria ? ` em ${escapeHtml(categoria)}` : ''}</h2>
            <p>Tente outra palavra ou fale connosco: também fazemos por encomenda.</p>
            <div class="sem-resultados-acoes">
                ${verTodas}
                <a class="btn btn-primary" href="${escapeHtml(linkWhatsApp(mensagem))}" target="_blank" rel="noopener">Perguntar no WhatsApp</a>
            </div>
        </div>
        ${sugestoes.length ? `<h2 class="sugestoes-titulo">Talvez goste de</h2>${grelha(sugestoes)}` : ''}
    `;
}

export function iniciarCatalogo(produtos, pesquisar) {
    const barra = document.querySelector('[data-catalogo]');
    const alvo = document.querySelector('[data-catalogo-resultados]');

    if (!barra || !alvo) {
        return;
    }

    const input = barra.querySelector('[data-catalogo-input]');
    const limpar = barra.querySelector('[data-catalogo-limpar]');
    const filtros = barra.querySelector('[data-catalogo-filtros]');
    const contador = barra.querySelector('[data-catalogo-contador]');
    const categorias = categoriasDe(produtos);
    const estado = { q: '', categoria: '' };
    let esperaUrl;

    filtros.innerHTML = [{ nome: 'Todos', slug: '' }, ...categorias]
        .map(({ nome, slug }) => `<button class="filtro" type="button" data-categoria="${slug}">${escapeHtml(nome)}</button>`)
        .join('');

    const lerUrl = () => {
        const params = new URLSearchParams(window.location.search);
        const slug = params.get('categoria') || '';
        estado.q = params.get('q') || '';
        estado.categoria = categorias.some((categoria) => categoria.slug === slug) ? slug : '';
        input.value = estado.q;
    };

    const gravarUrl = () => {
        const params = new URLSearchParams();
        if (estado.q.trim()) params.set('q', estado.q.trim());
        if (estado.categoria) params.set('categoria', estado.categoria);
        const texto = params.toString();
        const novo = window.location.pathname + (texto ? `?${texto}` : '');

        if (novo !== window.location.pathname + window.location.search + window.location.hash) {
            window.history.replaceState(null, '', novo);
        }
    };

    const mostrar = () => {
        const consulta = estado.q.trim();
        const categoria = categorias.find(({ slug }) => slug === estado.categoria);
        const encontrados = pesquisar(consulta);
        const visiveis = categoria
            ? encontrados.filter((produto) => produto.categoria === categoria.nome)
            : encontrados;

        filtros.querySelectorAll('[data-categoria]').forEach((botao) => {
            botao.setAttribute('aria-pressed', String(botao.dataset.categoria === estado.categoria));
        });
        limpar.hidden = !consulta && !categoria;

        const nome = consulta ? ['resultado', 'resultados'] : ['produto', 'produtos'];
        contador.textContent = `${visiveis.length} ${nome[visiveis.length === 1 ? 0 : 1]}`
            + (consulta ? ` para “${consulta}”` : '')
            + (categoria ? ` em ${categoria.nome}` : '');

        if (!visiveis.length) {
            alvo.innerHTML = semResultadosHtml(consulta, {
                categoria: categoria?.nome,
                noutras: encontrados.length,
                sugestoes: produtosEmDestaque().slice(0, 3)
            });
        } else if (consulta) {
            alvo.innerHTML = grelha(visiveis);
        } else {
            alvo.innerHTML = categorias
                .map((item, i) => ({ ...item, numero: String(i + 1).padStart(2, '0') }))
                .filter(({ slug }) => !categoria || slug === categoria.slug)
                .map(({ nome: titulo, slug, numero }) => `
                    <section class="categoria-produtos" aria-labelledby="categoria-${slug}">
                        <div class="categoria-cabecalho"><span aria-hidden="true">${numero}</span><h2 id="categoria-${slug}">${escapeHtml(titulo)}</h2></div>
                        ${grelha(produtos.filter((produto) => produto.categoria === titulo))}
                    </section>
                `).join('');
        }
    };

    const atualizar = (mudanca, { esperar = false } = {}) => {
        Object.assign(estado, mudanca);
        mostrar();
        clearTimeout(esperaUrl);
        // Enquanto se escreve, o URL só muda depois de uma pausa.
        esperaUrl = setTimeout(gravarUrl, esperar ? 600 : 0);
    };

    // Endereços como produtos#produto-bolo-coco vão direitos ao produto.
    const irParaProduto = ({ rolar = true } = {}) => {
        let id = '';
        try {
            id = decodeURIComponent(window.location.hash.slice(PREFIXO.length));
        } catch {
            return false;
        }

        if (!window.location.hash.startsWith(PREFIXO) || !produtoPorId(id)) {
            return false;
        }

        clearTimeout(esperaUrl);
        Object.assign(estado, { q: '', categoria: '' });
        input.value = '';
        mostrar();

        const card = document.getElementById(`produto-${id}`);
        card.classList.add('is-highlighted');
        card.focus({ preventScroll: true });
        if (rolar) {
            card.scrollIntoView({ behavior: 'instant', block: 'center' });
        }
        return true;
    };

    input.addEventListener('input', () => atualizar({ q: input.value }, { esperar: true }));

    barra.addEventListener('submit', (event) => {
        event.preventDefault();
        atualizar({ q: input.value });
        input.blur(); // fecha o teclado do telemóvel
    });

    limpar.addEventListener('click', () => {
        input.value = '';
        atualizar({ q: '', categoria: '' });
        input.focus();
    });

    filtros.addEventListener('click', (event) => {
        const botao = event.target.closest('[data-categoria]');
        if (botao) {
            atualizar({ categoria: botao.dataset.categoria });
        }
    });

    alvo.addEventListener('click', (event) => {
        if (event.target.closest('[data-todas-categorias]')) {
            atualizar({ categoria: '' });
            input.focus();
        }
    });

    window.addEventListener('hashchange', () => irParaProduto());
    window.addEventListener('popstate', () => {
        if (!window.location.hash) {
            lerUrl();
            mostrar();
        }
    });

    // O campo já tem o que vinha no endereço, ou o que se escreveu antes de os produtos chegarem.
    const escrito = input.value;
    lerUrl();
    estado.q = escrito;
    input.value = escrito;

    // A primeira deslocação para os resultados é feita por js/inicio.js, antes de a página ser desenhada.
    if (!irParaProduto({ rolar: window.sonhos.chegouAgora() })) {
        mostrar();
    }
}
