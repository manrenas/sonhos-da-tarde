let produtos = [];

async function lerJson(ficheiro) {
  const resposta = await fetch(`data/${ficheiro}`);

  if (!resposta.ok) {
    throw new Error(`${ficheiro}: ${resposta.status}`);
  }

  return resposta.json();
}

// Os sinónimos são um extra: se falharem ou demorarem, a pesquisa funciona sem eles.
export async function carregarDados() {
  const sinonimos = lerJson('sinonimos.json').then((dados) => dados ?? {}, () => ({}));
  const lista = await lerJson('produtos.json');

  if (!Array.isArray(lista) || !lista.length) {
    throw new Error('produtos.json: sem produtos');
  }

  definirProdutos(lista);
  return { produtos, sinonimos: await Promise.race([sinonimos, new Promise((resolve) => { setTimeout(resolve, 1000, {}); })]) };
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
