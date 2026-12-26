// Prepara data/produtos.json para publicar: cria os ids que faltam, reduz as fotos novas
// e avisa sobre produtos mal preenchidos. Correr de novo sem mudanças não altera nada.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { caminhoDeFotoValido, idValido, problemasDe } from '../js/data/validar.js';

const LADO_MAXIMO = 1000;
const QUALIDADE = 80;
const VERSOES_ANTERIORES = 30;

const existe = (ficheiro) => fs.access(ficheiro).then(() => true, () => false);

function slug(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function livre(base, ocupado) {
    let nome = base;
    for (let n = 2; ocupado(nome); n += 1) {
        nome = `${base}-${n}`;
    }
    return nome;
}

// Versões anteriores de data/produtos.json no Git, da mais recente para a mais antiga.
function lerHistorico(raiz) {
    const git = (...args) => execFileSync('git', args, { cwd: raiz, encoding: 'utf8', maxBuffer: 2 ** 26, stdio: ['ignore', 'pipe', 'ignore'] });

    try {
        const commits = git('log', `-${VERSOES_ANTERIORES}`, '--format=%H', '--', 'data/produtos.json').split('\n').filter(Boolean);
        return commits.flatMap((commit) => {
            try {
                const lista = JSON.parse(git('show', `${commit}:./data/produtos.json`));
                return Array.isArray(lista) ? [lista.filter((produto) => produto && typeof produto === 'object')] : [];
            } catch {
                return [];
            }
        });
    } catch {
        return []; // fora de um repositório Git
    }
}

// Identifica a foto, com ou sem a conversão para WebP.
function chaveDaFoto(caminho) {
    const { dir, name } = path.posix.parse(String(caminho ?? ''));
    return `${dir}/${slug(name)}`;
}

// Um id válido nunca muda, mesmo que o nome mude. Num duplicado, o primeiro fica com o id.
// Se o painel gravar por cima e perder um id já dado, volta-se a encontrá-lo pela foto.
function completarIds(produtos, historico) {
    const ids = new Set();
    const semId = [];

    produtos.forEach((produto, indice) => {
        if (idValido(produto.id) && !ids.has(produto.id)) {
            ids.add(produto.id);
        } else {
            semId.push(indice);
        }
    });

    for (const indice of semId) {
        const { nome, imagem } = produtos[indice];
        const anterior = imagem && historico.flat().find((produto) => idValido(produto.id)
            && !ids.has(produto.id)
            && chaveDaFoto(produto.imagem) === chaveDaFoto(imagem));
        const id = anterior?.id ?? livre(slug(nome) || 'produto', (tentativa) => ids.has(tentativa));
        ids.add(id);
        const { id: _antigo, ...resto } = produtos[indice];
        produtos[indice] = { id, ...resto };
    }
}

// O texto da foto está escondido no painel: se a foto mudou, deixa de servir e o site usa o nome.
function retirarTextoDeOutraFoto(produto, historico) {
    const deOutraFoto = produto.alt && historico.some((lista) => lista.some((anterior) => anterior.id === produto.id
        && anterior.alt === produto.alt
        && chaveDaFoto(anterior.imagem) !== chaveDaFoto(produto.imagem)));

    if (deOutraFoto) {
        delete produto.alt;
    }
}

// As fotos usadas noutras páginas não se apagam.
async function usadaNoutrasPaginas(raiz, caminho) {
    const paginas = (await fs.readdir(raiz)).filter((nome) => nome.endsWith('.html')).map((nome) => path.join(raiz, nome));
    const estilos = path.join(raiz, 'css/style.css');
    const ficheiros = [...paginas, ...(await existe(estilos) ? [estilos] : [])];
    const textos = await Promise.all(ficheiros.map((ficheiro) => fs.readFile(ficheiro, 'utf8')));
    return textos.some((conteudo) => conteudo.includes(caminho));
}

// Devolve o caminho a usar no JSON, ou lança um erro com uma explicação para quem edita.
async function prepararFoto(raiz, caminho) {
    const original = path.join(raiz, caminho);
    const { dir, name } = path.posix.parse(caminho);
    const nomeWebp = slug(name) || 'foto';

    if (!await existe(original)) {
        // O painel pode regravar o caminho antigo de uma foto que já foi convertida.
        const convertida = `${dir}/${nomeWebp}.webp`;
        if (await existe(path.join(raiz, convertida))) {
            return { caminho: convertida, convertida: false };
        }
        throw new Error('a foto não existe');
    }

    try {
        const dados = await fs.readFile(original);
        const { format, width, height, orientation = 1 } = await sharp(dados).metadata();

        if (format === 'webp' && width <= LADO_MAXIMO && height <= LADO_MAXIMO && orientation === 1) {
            await sharp(dados).stats(); // confirma que o ficheiro está inteiro
            return { caminho, convertida: false };
        }

        const reduzida = await sharp(dados)
            .autoOrient()
            .resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: QUALIDADE })
            .toBuffer();

        const ocupados = new Set(await fs.readdir(path.dirname(original)));
        const nome = livre(nomeWebp, (tentativa) => `${tentativa}.webp` !== path.basename(caminho) && ocupados.has(`${tentativa}.webp`));
        const destino = `${dir}/${nome}.webp`;

        await fs.writeFile(path.join(raiz, destino), reduzida);

        if (destino !== caminho && !await usadaNoutrasPaginas(raiz, caminho)) {
            await fs.unlink(original);
        }

        return { caminho: destino, convertida: true, antes: dados.length, depois: reduzida.length };
    } catch (erro) {
        throw new Error('a foto está estragada ou num formato que não dá para abrir', { cause: erro });
    }
}

export async function prepararProdutos(raiz) {
    const ficheiro = path.join(raiz, 'data/produtos.json');
    const antes = JSON.parse(await fs.readFile(ficheiro, 'utf8'));

    if (!Array.isArray(antes) || !antes.length) {
        throw new Error('data/produtos.json não tem uma lista de produtos.');
    }

    const problemas = antes.map(problemasDe);
    const produtos = antes.map((produto) => (produto && typeof produto === 'object' && !Array.isArray(produto) ? { ...produto } : {}));
    const convertidas = [];
    const fotos = new Map();

    for (const [indice, produto] of produtos.entries()) {
        if (typeof produto.disponivel !== 'boolean') {
            produto.disponivel = true;
        }

        if (!caminhoDeFotoValido(produto.imagem)) {
            continue;
        }

        const original = produto.imagem;

        if (!fotos.has(original)) {
            fotos.set(original, await prepararFoto(raiz, original).catch((erro) => ({ erro: erro.message })));
        }

        const foto = fotos.get(original);

        if (foto.erro) {
            problemas[indice].push(foto.erro);
            continue;
        }

        produto.imagem = foto.caminho;

        if (foto.convertida) {
            convertidas.push({ de: original, ...foto });
        }
    }

    const historico = lerHistorico(raiz);
    completarIds(produtos, historico);
    produtos.forEach((produto) => retirarTextoDeOutraFoto(produto, historico));

    // Compara os dados e não o texto: o painel e este script podem formatar de maneira diferente.
    const mudou = JSON.stringify(antes) !== JSON.stringify(produtos);

    if (mudou) {
        await fs.writeFile(ficheiro, `${JSON.stringify(produtos, null, 2)}\n`);
    }

    return {
        mudou,
        convertidas,
        avisos: problemas.flatMap((lista, indice) => (lista.length
            ? [`Produto ${indice + 1}${produtos[indice].nome ? ` (${String(produtos[indice].nome)})` : ''}: ${lista.join('; ')}.`]
            : []))
    };
}

/* ---------- Linha de comandos ---------- */

// Os nomes são escritos por pessoas: não podem criar comandos nem linhas novas no registo.
const limpar = (texto) => texto.replace(/[\r\n]+/g, ' ').replace(/%/g, '%25');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const raiz = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
    const { mudou, convertidas, avisos } = await prepararProdutos(raiz);
    const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;

    convertidas.forEach(({ caminho, antes, depois }) => console.log(limpar(`Foto reduzida: ${caminho} (${kb(antes)} -> ${kb(depois)})`)));
    avisos.forEach((aviso) => console.log(`::warning title=Produto com problemas::${limpar(aviso)}`));
    console.log(mudou ? 'Lista de produtos atualizada.' : 'Nada para atualizar.');

    if (process.env.GITHUB_OUTPUT) {
        await fs.appendFile(process.env.GITHUB_OUTPUT, `problemas=${avisos.length}\n`);
    }

    if (process.env.GITHUB_STEP_SUMMARY && avisos.length) {
        const linhas = avisos.map((aviso) => `- ${limpar(aviso).replace(/[<>`[\]|*_]/g, ' ')}`);
        await fs.writeFile(process.env.GITHUB_STEP_SUMMARY, `### Produtos por corrigir no painel\n\nO resto do site foi publicado.\n\n${linhas.join('\n')}\n`);
    }
}
