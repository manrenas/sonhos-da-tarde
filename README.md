# sonhos-da-tarde
Website institucional da padaria e pastelaria Sonhos da Tarde, desenvolvido para apresentar produtos, serviços e informações da marca.


## Trabalhar no site

- Ver localmente: `npm start` e abrir http://localhost:8000
- Preparar, uma só vez: `npm ci`
- Testar: `npm test`. Inclui testes num Chrome a sério (contador, saltos de layout, rede lenta); sem Chrome instalado, esses são saltados
- Gerar o que se publica: `npm run site` cria `_site`. Para o ver tal como fica: `node server.js _site`
- Produtos: `data/produtos.json`
- Preço mínimo: `"aPartirDe": true` no produto mostra “a partir de” no preço e no total da lista de pedido
- Sinónimos da pesquisa: `data/sinonimos.json`. À esquerda a palavra usada no site, à direita as que os clientes também escrevem: `"amendoim": ["ginguba"]`

## Como abre depressa e sem saltos

- `js/inicio.js` corre antes de a página ser desenhada: tema, contador da lista e toques dados cedo demais
- Não dar `view-transition-name` ao `.header`: o vidro deixa de desfocar a página
- Os cartões `provisorio` do Início, de Produtos e da Lista guardam o lugar até os produtos chegarem
- `scripts/juntar-site.mjs` faz os cartões provisórios com os produtos, põe os estilos e as letras dentro das páginas, junta os módulos num ficheiro e põe `?v=` nas imagens. Com `_headers`, ficam guardadas um ano; uma foto trocada com o mesmo nome muda de `?v=` e aparece logo
- Imagem de partilha (`partilha-marca.jpg`): vai sem `?v=`. Para a trocar, use um nome de ficheiro novo
- Letra Poppins (WOFF2, só caracteres do português), feita a partir dos `.ttf`:
  `pyftsubset Poppins-Regular.ttf --flavor=woff2 --layout-features=kern,liga,mark,mkmk,ccmp,locl --unicodes=U+20-7E,U+A0-FF,U+152-153,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+20AC,U+2190-2193,U+2212,U+2605`
