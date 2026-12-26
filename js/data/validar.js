// Regras de um produto, usadas pelo site e por scripts/preparar-produtos.mjs.
const texto = (valor) => typeof valor === 'string' && valor.trim() !== '';

export const idValido = (id) => typeof id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id);

// No site publicado, scripts/juntar-site.mjs acrescenta "?v=" ao endereço das fotos.
export function caminhoDeFotoValido(caminho) {
  return texto(caminho) && /^assets\/[^?#\\]+(\?v=[0-9a-f]{10})?$/.test(caminho) && !caminho.split('/').includes('..');
}

export function problemasDe(produto) {
  if (!produto || typeof produto !== 'object' || Array.isArray(produto)) {
    return ['não está preenchido'];
  }

  return [
    texto(produto.nome) || 'falta o nome',
    texto(produto.categoria) || 'falta a categoria',
    (Number.isFinite(produto.preco) && produto.preco > 0) || 'o preço tem de ser um número maior do que zero',
    caminhoDeFotoValido(produto.imagem) || 'falta a foto'
  ].filter((resultado) => resultado !== true);
}

// Só o que o site pode mostrar: um produto mal preenchido é ignorado e os outros continuam.
export function produtosVisiveis(lista) {
  if (!Array.isArray(lista)) {
    throw new Error('A lista de produtos não é válida.');
  }

  const ids = new Set();

  return lista.filter((produto, indice) => {
    const problemas = problemasDe(produto);

    if (!problemas.length && (!idValido(produto.id) || ids.has(produto.id))) {
      problemas.push('o código interno falta ou está repetido');
    }

    if (problemas.length) {
      console.warn(`Produto ${indice + 1} ignorado: ${problemas.join(', ')}.`);
      return false;
    }

    ids.add(produto.id);
    return produto.disponivel !== false;
  }).map((produto) => ({
    ...produto,
    palavras: Array.isArray(produto.palavras) ? produto.palavras.filter(texto) : []
  }));
}
