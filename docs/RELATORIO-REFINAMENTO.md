# Relatório do refinamento

Branch `menu-e-vidro`, 26 de dezembro de 2026. Objetivo: nada pisca, salta ou aparece errado ao abrir ou trocar de página.

**Ver:** https://sonhosdatarde.pages.dev. Publicado e juntado ao `main` depois de aprovado; o GitHub Pages continua ligado.

## Resultado

| Meta | Antes | Depois |
|---|---|---|
| Contador nunca errado | "0" à vista nas 12 páginas | certo em todos os quadros |
| Salto de layout abaixo de 0,05 | até 0,23 (Lista) | 0 ao abrir qualquer página; no máximo 0,01 ao navegar pelo menu |
| Nenhum ícone em branco no cabeçalho | 231 em 1520 amostras (4G), 720 em 1516 (3G) | 0 em 972 (4G), 0 em 1004 (3G) |
| Pedidos por página | 34 a 51 | 5 a 17 |

### Página a página

Telemóvel de 375 px, processador 4x mais lento, site na Cloudflare. "Aparece" é o primeiro desenho, em segundos.

| Página | Salto antes (4G) | Salto antes (3G) | Salto depois | Aparece em 3G: antes | depois |
|---|---|---|---|---|---|
| Início | 0,002 | 0,026 | 0 | 2,5 | 1,4 |
| Produtos | 0,041 | 0,041 | 0 | 2,7 | 1,3 |
| Sobre | 0,006 | 0,031 | 0 | 2,8 | 1,9 |
| Contacto | 0,003 | 0,003 | 0 | 2,7 | 1,3 |
| FAQ | 0,024 | 0,048 | 0 | 2,5 | 1,3 |
| Blog | 0,025 | 0,049 | 0 | 2,7 | 1,3 |
| Galeria | 0,003 | 0,027 | 0 | 2,8 | 1,3 |
| Lista | **0,230** | **0,228** | 0 | 2,4 | 1,2 |
| Depoimentos | 0,004 | 0,028 | 0 | 3,3 | 1,3 |
| Política | 0,002 | 0,002 | 0 | 2,3 | 1,4 |
| Termos | 0,034 | 0,034 | 0 | 2,3 | 1,3 |
| 404 | 0,003 | 0,003 | 0 | 3,4 | 1,6 |

Os saltos repetem-se sempre iguais; os tempos variam com a internet do momento. Na última medição em 3G foram de 1,3 a 2,5 s. Medindo o Início das duas versões alternadamente, em 3G: 1,6 a 1,8 s antes, 1,0 a 1,4 s depois. Com 4G lento, as páginas aparecem em 0,7 a 0,95 s (antes, 1,2 a 1,7 s).

O Início continua a precisar de 5 s (4G) a 11 s (3G) para ter todas as fotografias: são cerca de 600 KB. Não atrasam nem mexem o resto.

## O que mudou

- **Contador:** começa escondido, sem número no HTML, e é preenchido antes de a página se desenhar. Atualiza ao voltar atrás e entre separadores. Não conta produtos que já não existem.
- **Cabeçalho:** ícones e logótipo vão dentro da página, já no tema certo.
- **Letra:** Poppins reduzida ao português (8 KB em vez de 155 KB por ficheiro). Vai dentro da página: o texto nunca muda de letra à vista.
- **Troca de página:** sem realce azul, botões com estado pressionado, menu aberto até à página nova, transição de 0,18 s (desligada com "reduzir movimento"), endereços sem `.html`.
- **Produtos, Início e Lista:** cartões provisórios feitos com os próprios produtos, por isso com a altura exata.
- **Falhas de rede:** aviso com "Tentar de novo" e WhatsApp, aos 8 s ou quando há erro, sem mexer a página. Também aparece se o próprio JavaScript não chegar.
- **Toques cedo demais:** lupa, menu, tema e carrossel respondem logo que podem; o toque não se perde.
- **Guardar em cache:** imagens um ano, com a versão no endereço. Uma foto trocada com o mesmo nome aparece logo. HTML, JS e produtos são sempre confirmados.
- **Partilha:** `partilha-marca.jpg` em todas as páginas, com título, descrição e endereço próprios.

## Decisões tomadas sem perguntar

1. **Cartões provisórios em vez de produtos já escritos no HTML.** Mais seguro com o painel.
2. **`esbuild` como ferramenta de publicação.** Não vai para o site.
3. **Estilos e letras dentro de cada página.** Cada página pesa mais uns 30 KB, mas o Início aparece cerca de 0,8 s mais cedo em 3G do que com ficheiros à parte.
4. **O efeito de "aparecer ao rolar" saiu.** No Blog, os cartões apareciam, sumiam e voltavam.
5. **Efeitos de passar o rato só onde há rato.** No telemóvel ficavam presos depois do toque.
6. **Nos 0,18 s da transição, só se guardam toques no cabeçalho.** Os outros podiam acionar algo da página errada.
7. **Botão do WhatsApp no telemóvel** espera até se saber se deve aparecer, para não surgir e desaparecer.
8. **Política e Termos** tinham o título e a descrição da Galeria: corrigido.
9. **`partilha.jpg` apagada**, porque deixou de ser usada.

## Revisão e tentativa de partir o site

Um agente reviu e outro tentou partir. Encontraram 4 defeitos graves, todos corrigidos:

- o vidro do cabeçalho e do menu tinha deixado de desfocar;
- o rodapé de Produtos saltava (até 0,97) se se rolasse antes de os produtos chegarem;
- o aviso de demora atirava o cliente para o rodapé;
- sem o JavaScript principal, os cartões cinzentos ficavam para sempre.

Também corrigido: texto da pesquisa apagado quando os produtos chegavam, toque perdido na Lista depois de escrever uma quantidade, `sinonimos.json` a bloquear os produtos, página a deslizar ao recarregar, carrossel a mostrar fotos por carregar, painel da lupa cortado com o telemóvel deitado.

Nas medições finais apareceram mais dois, meus: a transição era cancelada em um terço das trocas, e o menu abria e fechava com um toque durante a transição (14 falhas em 45). Agora: 245 trocas seguidas pelo menu, 0 falhas.

## Depois do relatório

- **Sobre:** o título deixou de ficar por cima da cara da Iracema. O topo tem o fundo e a altura das outras páginas. `iracema_mestre_lado.webp` ficou sem uso; não a apaguei.
- **Lupa com o telemóvel deitado** e **armazenamento cheio**: verificados e com teste próprio.

## Testes

- `npm test`: 50 de 50. Os novos cobrem contador, saltos, rede má, voltar atrás, dois separadores, armazenamento bloqueado e toques durante a troca, em 12 páginas e 3 larguras (375 claro, 768 escuro, 1366 claro).
- Navegação como cliente na pré-visualização: 3 larguras, lista vazia (claro) e cheia (escuro), rede normal e lenta. Contador sempre certo.
- Pesquisa, lista e mensagem do WhatsApp a 360 e 1366 px: tudo certo.
- Contraste nas 3 larguras e 2 temas: 0 falhas.

## Por fazer

**Precisa de si**

- Ver o site num telemóvel. Só testei em Chrome; em Safari e Firefox não.

**Ao juntar com `fase-3-painel`**

- Há conflitos em 7 ficheiros: `css/style.css`, `index.html`, `js/data/produtos.js`, `js/modules/products.js`, `package.json`, `package-lock.json`, `scripts/juntar-site.mjs`.
- Deve ficar o `juntar-site.mjs` deste branch, e a Action tem de instalar o `esbuild` (`npm ci`).
- Os cartões provisórios do Início têm de seguir os destaques escolhidos no painel.

**Defeitos pequenos que ficaram**

- As 6 fotografias do carrossel carregam todas logo (cerca de 600 KB).
- Os filtros de Produtos só respondem quando os produtos chegam.
- Mudar o tema e voltar atrás: os botões do cabeçalho demoram 0,1 s a mudar de cor.
- Com o armazenamento do navegador bloqueado, o tema escolhido não passa para a página seguinte.
- Com 1000 ou mais unidades na lista, em ecrãs de 320 px, a página fica 1 px mais larga.
- O botão flutuante do WhatsApp não existe em Blog, Galeria, Lista, Política, Termos e 404. Já era assim.
- Nenhuma página tem link para o Blog. Já era assim.
- No GitHub Pages, a página 404 aparece sem estilos.
- Há imagens e letras antigas sem uso na pasta `assets`. Não as apaguei.
