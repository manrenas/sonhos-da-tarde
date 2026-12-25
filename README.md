# sonhos-da-tarde
Website institucional da padaria e pastelaria Sonhos da Tarde, desenvolvido para apresentar produtos, serviços e informações da marca.


## Trabalhar no site

- Ver localmente: `npm start` e abrir http://localhost:8000
- Preparar os testes, uma só vez: `npm ci`
- Testar: `npm test`
- Produtos: editam-se no painel ([guia](docs/GUIA-PAINEL.md)) e ficam em `data/produtos.json`
- Campos do painel: `.pages.yml`. Um campo do JSON que não esteja lá é apagado ao gravar
- Ao chegar ao `main`, `.github/workflows/publicar.yml` cria os ids, reduz as fotos novas e publica o site. Localmente: `npm run preparar`
- Site: https://sonhosdatarde.pages.dev, na Cloudflare Pages. `node scripts/juntar-site.mjs` junta em `_site` só o que é público
- Preço mínimo: `"aPartirDe": true` no produto mostra “a partir de” no preço e no total da lista de pedido
- Sinónimos da pesquisa: `data/sinonimos.json`. À esquerda a palavra usada no site, à direita as que os clientes também escrevem: `"amendoim": ["ginguba"]`

## Segredos para publicar

A Action precisa de dois segredos no GitHub, em **Settings > Secrets and variables > Actions**:

- `CLOUDFLARE_API_TOKEN`: token só com a permissão **Account > Cloudflare Pages > Edit**
- `CLOUDFLARE_ACCOUNT_ID`: identificador da conta Cloudflare

Nunca os escreva em ficheiros, mensagens ou commits. Se o token for exposto, apague-o na Cloudflare e crie outro.
