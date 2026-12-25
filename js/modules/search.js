import { formatarPrecoProduto } from '../data/produtos.js';
import { escapeHtml } from './html.js';
import { deslize } from './scroll.js';

/* ---------- Motor de pesquisa (sem DOM, testado em tests/) ---------- */

const MAX_SUGESTOES = 6;
const PALAVRAS_IGNORADAS = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'para', 'e']);

// Do campo mais importante para o menos importante. O preço fica de fora.
const PESOS = { nome: 100, palavras: 40, categoria: 15, descricao: 5 };
const EXATA = 1;
const INICIO = 0.7;
const APROXIMADA = 0.5;

export function normalize(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function palavrasDe(texto) {
    return normalize(texto).split(' ').filter((palavra) => palavra && !PALAVRAS_IGNORADAS.has(palavra));
}

const PLURAIS = [
    [/(oes|aes|aos)$/, 'ao'], // pães -> pão
    [/([aeo])is$/, '$1l'],    // rissóis -> rissol
    [/ns$/, 'm'],
    [/([rz])es$/, '$1'],      // flores -> flor
    [/s$/, '']
];

function singular(palavra) {
    if (palavra.length < 4) {
        return palavra;
    }

    const regra = PLURAIS.find(([fim]) => fim.test(palavra));
    return regra ? palavra.replace(regra[0], regra[1]) : palavra;
}

// Número de letras trocadas, a mais, a menos ou fora de ordem.
function distancia(a, b) {
    const linhas = [Array.from({ length: b.length + 1 }, (_, j) => j)];

    for (let i = 1; i <= a.length; i += 1) {
        linhas[i] = [i];
        for (let j = 1; j <= b.length; j += 1) {
            const custo = a[i - 1] === b[j - 1] ? 0 : 1;
            linhas[i][j] = Math.min(linhas[i - 1][j] + 1, linhas[i][j - 1] + 1, linhas[i - 1][j - 1] + custo);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                linhas[i][j] = Math.min(linhas[i][j], linhas[i - 2][j - 2] + 1);
            }
        }
    }

    return linhas[a.length][b.length];
}

function parecida(procurada, palavra) {
    if (procurada.length < 4 || palavra.length < 4) {
        return false;
    }

    // Palavras curtas têm de começar pela mesma letra ("cola" não é "bola").
    if (procurada.length < 6 && procurada[0] !== palavra[0]) {
        return false;
    }

    if (distancia(singular(procurada), singular(palavra)) <= (procurada.length >= 8 ? 2 : 1)) {
        return true;
    }

    // Palavra ainda a ser escrita: "chocla" -> "chocola(te)".
    return procurada.length >= 6
        && palavra.length > procurada.length
        && distancia(procurada, palavra.slice(0, procurada.length + 1)) <= 1;
}

function qualidade(procurada, palavra, aceitaErros) {
    if (singular(procurada) === singular(palavra)) {
        return EXATA;
    }

    if (palavra.startsWith(procurada)) {
        return INICIO;
    }

    return aceitaErros && parecida(procurada, palavra) ? APROXIMADA : 0;
}

function pontuar(entrada, procurada, aceitaErros) {
    let melhor = 0;

    for (const [campo, peso] of Object.entries(PESOS)) {
        for (const palavra of entrada.campos[campo]) {
            const valor = qualidade(procurada, palavra, aceitaErros);
            // Na descrição só contam palavras completas e bem escritas:
            // "pau" não deve encontrar "pausa".
            if (campo !== 'descricao' || valor === EXATA) {
                melhor = Math.max(melhor, peso * valor);
            }
        }
    }

    return melhor;
}

export function criarPesquisa(produtos, sinonimos = {}) {
    const grupos = Object.entries(sinonimos).map(([termo, outros]) => ({
        termo: palavrasDe(termo).map(singular),
        outros: [].concat(outros).flatMap(palavrasDe)
    }));

    const comSinonimos = (texto) => {
        const palavras = palavrasDe(texto);
        const base = new Set(palavras.map(singular));
        const extra = grupos
            .filter(({ termo }) => termo.length && termo.every((palavra) => base.has(palavra)))
            .flatMap(({ outros }) => outros);
        return [...new Set([...palavras, ...extra])];
    };

    const indice = produtos.map((produto) => ({
        produto,
        nome: palavrasDe(produto.nome).join(' '),
        campos: {
            nome: comSinonimos(produto.nome),
            palavras: comSinonimos([].concat(produto.palavras || []).join(' ')),
            categoria: comSinonimos(produto.categoria),
            descricao: comSinonimos(produto.descricao)
        }
    }));

    // Devolve os produtos que contêm todas as palavras conhecidas, por relevância.
    return function pesquisar(consulta) {
        let procuradas = palavrasDe(consulta);

        // Uma letra solta no fim é uma palavra que ainda está a ser escrita.
        if (procuradas.length > 1 && procuradas.at(-1).length === 1) {
            procuradas = procuradas.slice(0, -1);
        }

        if (!procuradas.length) {
            return normalize(consulta) || !String(consulta ?? '').trim() ? [...produtos] : [];
        }

        const frase = procuradas.join(' ');
        const procurar = (palavras, aceitaErros) => indice
            .map((entrada) => {
                const pontos = palavras.map((palavra) => pontuar(entrada, palavra, aceitaErros(palavra)));
                const bonus = (entrada.nome === frase ? 50 : 0) + (entrada.nome.startsWith(frase) ? 10 : 0);
                return {
                    produto: entrada.produto,
                    pontos: pontos.every(Boolean) ? pontos.reduce((soma, valor) => soma + valor, bonus) : 0
                };
            })
            .filter(({ pontos }) => pontos > 0)
            .sort((a, b) => b.pontos - a.pontos)
            .map(({ produto }) => produto);

        // Só se aceitam erros quando a palavra, tal como foi escrita, não existe.
        const existe = (palavra, aceitaErros) => indice.some((entrada) => pontuar(entrada, palavra, aceitaErros));
        const tentativas = [() => false, (palavra) => !existe(palavra, false), () => true];

        for (const tentativa of tentativas) {
            const resultados = procurar(procuradas, tentativa);
            if (resultados.length) {
                return resultados;
            }
        }

        // "doces festa": se nada tem todas as palavras, ignoram-se as que não
        // existem no catálogo, nem com erros.
        const conhecidas = procuradas.filter((palavra) => existe(palavra, true));
        return conhecidas.length && conhecidas.length < procuradas.length
            ? pesquisar(conhecidas.join(' '))
            : [];
    };
}

/* ---------- Sugestões no cabeçalho ---------- */

export function linkProduto(produto) {
    return `produtos#produto-${encodeURIComponent(produto.id)}`;
}

function sugestaoHtml(produto, indice) {
    return `
        <li class="search-suggestion" id="sugestao-${indice}" role="option" aria-selected="false" data-href="${escapeHtml(linkProduto(produto))}">
            <img src="${escapeHtml(produto.imagem)}" alt="" width="48" height="48">
            <span>${escapeHtml(produto.nome)}</span>
            <small>${escapeHtml(formatarPrecoProduto(produto))}</small>
        </li>
    `;
}

// Funciona antes de os produtos chegarem: "carregar" pede-os (ou insiste, com true) e "usar" entrega o motor de pesquisa.
export function iniciarPesquisa(carregar) {
    const wrapper = document.querySelector('[data-search]');
    const form = document.querySelector('[data-search-form]');
    const input = document.querySelector('[data-search-input]');
    const lista = document.querySelector('[data-search-suggestions]');
    const toggle = document.querySelector('[data-search-toggle]');

    if (!wrapper || !form || !input || !lista || !toggle) {
        return null;
    }

    // Na página de produtos há um campo próprio, que filtra a página toda.
    const campoDaPagina = document.querySelector('[data-catalogo-input]');
    if (campoDaPagina) {
        toggle.removeAttribute('aria-expanded');
        toggle.addEventListener('click', () => {
            campoDaPagina.focus({ preventScroll: true });
            campoDaPagina.scrollIntoView({ behavior: deslize(), block: 'center' });
        });
        return null;
    }

    let ativa = -1;
    let pesquisar = null;
    let falha = ''; // '', 'demora' ou 'erro'

    lista.id = 'search-suggestions';
    lista.setAttribute('role', 'listbox');
    lista.setAttribute('aria-label', 'Produtos sugeridos');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', lista.id);
    input.setAttribute('aria-expanded', 'false');
    input.autocomplete = 'off';
    lista.insertAdjacentHTML('afterend', `
        <p class="search-status" role="status" data-search-status></p>
        <button class="search-all" type="button" data-search-retry hidden>Tentar de novo</button>
        <a class="search-all" href="produtos" data-search-all hidden>Ver todos os resultados</a>
    `);

    const estado = wrapper.querySelector('[data-search-status]');
    const verTodos = wrapper.querySelector('[data-search-all]');
    const tentar = wrapper.querySelector('[data-search-retry]');
    const linkResultados = () => `produtos?q=${encodeURIComponent(input.value.trim())}`;

    const marcar = (indice) => {
        const opcoes = [...lista.children];
        ativa = indice;
        opcoes.forEach((opcao, i) => opcao.setAttribute('aria-selected', String(i === ativa)));

        if (opcoes[ativa]) {
            input.setAttribute('aria-activedescendant', opcoes[ativa].id);
            opcoes[ativa].scrollIntoView({ block: 'nearest' });
        } else {
            input.removeAttribute('aria-activedescendant');
        }
    };

    const mostrar = () => {
        const consulta = input.value.trim();
        const resultados = consulta && pesquisar ? pesquisar(consulta) : [];

        lista.innerHTML = resultados.slice(0, MAX_SUGESTOES).map(sugestaoHtml).join('');
        input.setAttribute('aria-expanded', String(resultados.length > 0));
        verTodos.hidden = resultados.length <= MAX_SUGESTOES;
        verTodos.href = linkResultados();
        marcar(-1);

        tentar.hidden = !falha;

        if (falha) {
            estado.textContent = falha === 'demora' ? 'Os produtos estão a demorar a chegar.' : 'Não foi possível carregar os produtos.';
        } else if (!consulta) {
            estado.textContent = '';
        } else if (!pesquisar) {
            estado.textContent = 'A carregar os produtos…';
        } else if (!resultados.length) {
            estado.textContent = `Sem resultados para “${consulta}”.`;
        } else {
            estado.textContent = resultados.length === 1 ? '1 resultado' : `${resultados.length} resultados`;
        }
    };

    const abrir = () => {
        wrapper.classList.add('is-open');
        toggle.setAttribute('aria-expanded', 'true');
        input.focus();
        if (!pesquisar) {
            carregar();
        }
        mostrar();
    };

    const fechar = () => {
        wrapper.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        input.setAttribute('aria-expanded', 'false');
        marcar(-1);
    };

    toggle.addEventListener('click', () => (wrapper.classList.contains('is-open') ? fechar() : abrir()));
    input.addEventListener('input', mostrar);
    tentar.addEventListener('click', () => {
        input.focus();
        carregar(true);
    });

    // Ao voltar atrás, a página aparece com a pesquisa fechada.
    window.addEventListener('pagehide', fechar);

    input.addEventListener('keydown', (event) => {
        const total = lista.children.length;

        if (total && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            const passo = event.key === 'ArrowDown' ? 1 : -1;
            // A posição -1 é o próprio campo de texto.
            marcar(((ativa + 1 + passo + total + 1) % (total + 1)) - 1);
        }
    });

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const escolhida = lista.children[ativa];

        if (escolhida) {
            window.location.href = escolhida.dataset.href;
        } else {
            window.location.href = input.value.trim() ? linkResultados() : 'produtos';
        }
    });

    lista.addEventListener('click', (event) => {
        const opcao = event.target.closest('[data-href]');
        if (opcao) {
            window.location.href = opcao.dataset.href;
        }
    });

    document.addEventListener('click', (event) => {
        if (!wrapper.contains(event.target)) {
            fechar();
        }
    });

    wrapper.addEventListener('focusout', (event) => {
        if (event.relatedTarget && !wrapper.contains(event.relatedTarget)) {
            fechar();
        }
    });

    wrapper.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && wrapper.classList.contains('is-open')) {
            event.preventDefault();
            fechar();
            toggle.focus();
        }
    });

    const mudar = (novaFalha, novaPesquisa = pesquisar) => {
        falha = novaFalha;
        pesquisar = novaPesquisa;
        if (wrapper.classList.contains('is-open')) {
            mostrar();
        }
    };

    return {
        aCarregar: () => mudar(''),
        falhou: (motivo) => mudar(motivo),
        usar: (motor) => mudar('', motor)
    };
}
