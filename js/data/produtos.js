let produtos = [];

async function lerJson(ficheiro) {
  const resposta = await fetch(new URL(`../../data/${ficheiro}`, import.meta.url));

  if (!resposta.ok) {
    throw new Error(`${ficheiro}: ${resposta.status}`);
  }

  return resposta.json();
}

// Os sinónimos são um extra: se falharem, a pesquisa funciona sem eles.
export async function carregarDados() {
  const [lista, sinonimos] = await Promise.all([
    lerJson('produtos.json'),
    lerJson('sinonimos.json').catch(() => ({}))
  ]);

  definirProdutos(lista);
  return { produtos, sinonimos };
}

export function definirProdutos(lista) {
  produtos = lista;
}

export function temNomeRepetido({ nome }) {
  return produtos.filter((produto) => produto.nome === nome).length > 1;
}

export function produtoPorId(id) {
  return produtos.find((produto) => produto.id === id) || null;
}

export function produtosEmDestaque() {
  return produtos.filter((produto) => produto.destaque);
}

export function formatarKwanza(valor) {
  return `${Number(valor || 0).toLocaleString('de-DE')} Kz`;
}

export function formatarPrecoProduto(produto) {
  const preco = `${produto?.aPartirDe ? 'a partir de ' : ''}${formatarKwanza(produto?.preco || 0)}`;
  return produto?.unidade ? `${preco}/${produto.unidade}` : preco;
}
