# Histórico de versões

A versão atual aparece em ⚙ Configurações, no rodapé.

## Próxima versão — em andamento

- **Segredos protegidos** (o site não muda): o Claude não abre `.env` nem chaves, e o Git passou a ignorar esses arquivos.
- **Trava contra golpe em issue** (o site não muda): o Claude só lê do GitHub o que o Mestre escreveu e pede o sim antes de mandar para a `main`, também quando o comando diz o repositório antes (`gh -R dono/repo ...`).
- **Robô do site mais seguro** (o site não muda): só vão ao ar os arquivos que o site usa, sem as ferramentas nem as instruções do Claude. As peças do robô ficam travadas numa versão exata, e uma vez por mês o Dependabot avisa se tiver versão nova delas.

## v1.19.0 — Escâner para carta no plástico, holo e dourada (16/12/2026)

- **Conferência fina com a imagem oficial.** O escâner achava a carta certa entre as parecidas quase sempre, mas com plástico, reflexo, holo ou carta dourada não tinha coragem de marcar. Agora, antes de decidir, ele compara a foto com a imagem oficial de cada candidata, ponto a ponto:
  - os pontos de reflexo (claros e sem cor) não contam;
  - a névoa e a faixa de brilho do plástico saem da conta;
  - o recorte pode deslizar um pouco, porque o lugar achado nunca é exato;
  - na carta dourada, que não tem a cor da imagem oficial, vale a luz e a sombra do desenho.
- **Menos carta errada marcada.** A conferência também tira cartas "parecidas por acaso" que antes eram marcadas.
- **Reimpressões do mesmo Pokémon com desenho quase igual** (Base Set × Base Set 2, por exemplo): se ficarem coladinhas, a carta fica em amarelo para o Mestre escolher a versão.
- **Câmera: junta até 3 quadros para tirar o reflexo.** Quando a primeira leitura não reconhece tudo, as releituras da mesma cena juntam os quadros. Como o reflexo anda quando a mão mexe um pouquinho, fica só o desenho.
- **Carta com reflexo forte não some mais da lista.** Com reflexo, o filtro rápido do desenho podia jogar fora a carta certa antes de comparar. Agora os melhores recortes são comparados com o banco inteiro.
- **Imagem reserva quando o TCGdex cai.** O servidor de imagens do TCGdex fica fora do ar com frequência. Agora as imagens vêm do pokemontcg.io (em inglês; o desenho é o mesmo), na grade, na carta aberta e na conferência do escâner. São 162 coleções, cada uma conferida pelo desenho. Em português não existe outra API aberta além do TCGdex.
- **Teste com fotos simuladas** (`node ferramentas/testar-escaner.js --comparar v1.18.0`): carta no plástico, holo, dourada, reflexos espalhados pela carta e página do fichário. Ele roda o escâner de verdade e compara com a versão anterior. Com 60 cartas e 12 páginas:

  | Situação | v1.18.0 certas | v1.19.0 certas | erradas (v1.18 → v1.19) |
  |---|---|---|---|
  | Carta limpa | 51 | 52 | 0 → 1 |
  | Plástico + reflexos | 35 | 39 | 3 → 2 |
  | Holo + plástico + reflexos | 23 | 31 | 3 → 3 |
  | Dourada + plástico + reflexos | 0 | 16 | 5 → 2 |
  | Reflexo forte + faixa de brilho | 11 | 20 | 1 → 2 |
  | Página: plástico + reflexos (108 bolsos) | 62 | 67 | 0 → 0 |
  | Página: reflexo forte (108 bolsos) | 45 | 51 | 0 → 0 |

  Com a carta fora do banco, a v1.19.0 não marca mais carta errada que a v1.18.0 (30 em 636 nas duas).
  O resto fica em amarelo ou "não reconheci", como antes. Com reflexo muito forte, o escâner às vezes ainda erra onde a carta está na foto. É o próximo ponto a melhorar.
- Tempo no teste (computador): metade das leituras em até 0,7 s (era 0,9 s); as 10% mais lentas, até 2,9 s (era 1,7 s). Na primeira vez que vê uma carta, o escâner baixa as imagens oficiais das candidatas (pequenas: no máximo 18 por carta, 12 por bolso da página; ficam guardadas).
- **Só para quem mexe no código (o site não muda): juntar mudanças e lançar de uma vez.** Agora cada mudança entra na `main` sem subir a versão e fica anotada aqui. O site só é publicado quando a versão muda (`.github/workflows/site.yml`, novo). Para lançar, use o comando **`/lancar-versao`** (novo, em `.claude/skills/lancar-versao/SKILL.md`), que sobe a versão, fecha esta seção e espera o seu OK.

## v1.18.0 — Carta pelo código do canto de baixo (04/12/2026)

- **Digite o código da carta e caia nela na hora.** No canto de baixo de toda carta nova vem o código da coleção e o número: **MEP 115**, **PFL 042**, **DLR 007**. É a identidade exata da carta. Agora dá para usar isso:
  - **no escâner**: toque na carta do painel e depois em **⌨ Código**. A carta certa é marcada, a errada é desmarcada, e o escâner aprende com a foto;
  - **no 📋 revisar**: no campo de busca, o nome ou o código;
  - **na 🔎 busca**: "MEP 115" mostra só essa carta.
  - Aceita do jeito que vier: "MEP 115", "mep115", "PFL PT 042/094", "DLR 7".
- **Por que o escâner não lê o código sozinho**: testamos. O leitor de texto do site não consegue ler o código nem na imagem oficial da carta (letra minúscula, dentro de uma caixinha escura, fonte estreita), e nas fotos do Mestre só saiu lixo. Ler errado seria pior que não ler. O desenho e as correções do Mestre continuam sendo o caminho do escâner.
- Lista dos códigos das coleções em `dados/codigos.txt` (184 coleções; o `ferramentas/gerar-catalogo.js` gera junto com o catálogo).

## v1.17.0 — O escâner aprende com o Mestre (04/12/2026)

- **🧠 O escâner aprende sozinho com as suas correções.** Quando você toca numa carta do painel e escolhe a certa (ou ✕ "nenhuma"), ou escolhe a certa no 📋, o escâner guarda a impressão do desenho da SUA foto, com o plástico do fichário e a luz da sua casa:
  - "é esta": da próxima vez, a mesma carta bate quase igual. Nos testes, o Spritzee de pertinho que ele não reconhecia passou a sair certo, com distância 4 (antes era 24);
  - "não é esta" (✕, ou trocou por outra): uma foto parecida com aquela não vira mais essa carta;
  - se ele tinha marcado a errada sozinho, desmarca quando você troca (antes ficavam as duas marcadas).
- **📤 Relatório do escâner** (em ⚙): junta as últimas leituras (a imagem e o que o escâner achou), as suas correções e o que ele aprendeu. No celular abre o "Compartilhar", e dá para mandar direto para o Claude. Com ele, o Claude passa o que você ensinou para o site (`dados/aprendidas.txt`, pelo `ferramentas/aprender.js`) e ajusta o reconhecimento com as suas fotos de verdade.
- **Menos carta errada marcada.** Com reflexo no plástico, sempre aparecia uma carta "parecida por acaso" entre as 20 mil: Ralts no lugar do Illumise, Zorua no lugar do Spritzee. Agora, antes de marcar, o escâner compara as cores do desenho da foto com as da imagem oficial da carta. Cores que não batem = não reconheci (vai para 📋, não marca errado). Cores em dúvida = fica em amarelo para você confirmar.
- **Promos novas no banco**: MEP 111 a 117, entre elas o Spritzee MEP 115, e outras cartas que saíram no TCGdex. O Spritzee não estava no banco, então o escâner chutava outra carta.
- **Carta de perto que não enche a tela** (como o Surskit, com a carta mais para um lado): a procura pela carta na imagem ficou mais fina e acha onde ela está.
- Texto do escâner: a página do fichário pode ser de 9 ou de 4 bolsos.

## v1.16.0 — Escâner lê com a carta na mão (01/12/2026)

- **Não lia com a carta na mão.** Antes de ler, o escâner esperava a imagem ficar totalmente parada e bem nítida. Com a carta na mão ela nunca fica parada, e de perto a câmera do celular desfoca. Aí ele ficava esperando para sempre, com "Segure parado" ou "Segure firme para focar". Agora:
  - ele espera um pouco por um quadro parado e nítido, e depois lê assim mesmo (o desenho aguenta imagem um pouco tremida e borrada);
  - o ajuste automático de brilho da câmera (flash, plástico brilhante) não conta mais como movimento;
  - a mão tremendo não é mais confundida com troca de carta. As réguas foram calibradas com as fotos do Mestre: a mesma carta tremendo muda até ~23, outra carta muda de ~29 para cima.
- **Escâner cego.** Depois de mandar um print ou com pouca memória, o celular podia "perder" as telas de desenho que o escâner usa para olhar a câmera. Ele passava a ver tudo preto e não lia mais nada até recarregar a página. Agora ele recria essas telas, reabre a câmera se ela parou, e o laço da câmera não morre com um erro (o 🔄 também o religa).
- **Carta pequena, de longe ou na mão no meio da sala**: é lida como carta solta, com o nome lido dentro dela. Para não marcar carta errada, só vale com o desenho bem parecido ou com o nome batendo.
- **Nome lido no lugar certo**: quando o desenho acha onde a carta está, o nome é lido dentro dela, e não no topo da imagem. O Hype da Emcee (DLR 092) passou a ser reconhecido.
- **Menos memória**: os ajudantes recebem só as impressões do desenho (números), nunca a imagem. Se um ajudante não responder em 5 s, o escâner faz o trabalho sozinho.
- A tela não trava mais que ~0,25 s durante a leitura, num celular simulado 6× mais lento que o computador.

## v1.15.1 — Escâner não trava mais o celular (01/12/2026)

- **O escâner lia sem parar e travava o celular.** Era um erro da v1.12.0. Para saber se a cena mudou, o escâner compara a imagem da câmera com a da última leitura, mas as duas miniaturas eram tiradas por caminhos diferentes e saíam com cor um pouco diferente. Com a carta parada, parecia sempre uma cena nova: o escâner lia de novo, e de novo, com o processador no máximo. Agora as duas são tiradas do mesmo jeito. Com a imagem parada, ele tenta 3 vezes e espera a carta mudar.
- **Erro na leitura não vira laço**: se o leitor de texto não baixar (internet ruim) ou algo der errado, o escâner segue só com o desenho. Se der erro mesmo assim, ele avisa e espera a carta mudar (ou o 🔄), em vez de tentar sem parar.
- **💡 Lanterna**:
  - tenta os dois jeitos que os celulares aceitam, sem desfazer o zoom e o foco;
  - fica amarela quando acende;
  - se o celular não deixar o navegador ligar a lanterna, avisa (antes falhava calado).
- No máximo 3 ajudantes na comparação do desenho (eram até 4), para sobrar fôlego para a câmera e a tela.

## v1.15.0 — Escâner muito mais rápido (29/11/2026)

- **Catálogo próprio** (`dados/cartas.txt`): nome, número e imagem das 21 mil cartas físicas, dentro do site. Antes, para dar nome às cartas parecidas, o escâner baixava a coleção inteira de cada uma da API. Agora não pede nada à internet.
- **Usa os outros núcleos do celular**: a comparação do desenho é dividida entre até 4 ajudantes trabalhando juntos. Se o navegador não deixar, roda do jeito de antes, com o mesmo resultado.
- **Não procura a mesma carta duas vezes**: na página, o que a busca já reconheceu é aproveitado. A busca também começa pelo meio da foto e para assim que acha uma carta clara.
- **Leitura do texto 4× mais rápida**: lê só o topo (nome) e o rodapé (número), não a carta inteira.
- Nos testes (computador, sem cache): página 3×3 de ~7 s para ~1,6 s; página de longe de ~4,5 s para ~0,6 s; carta solta de ~0,4 s para ~0,1 s; leitura do texto de ~1,8 s para ~0,4 s. O acerto é o mesmo.
- Gerador do catálogo: `node ferramentas/gerar-catalogo.js` (rode junto com o do banco de desenhos quando sair coleção nova).

## v1.14.1 — Escâner mais rápido e sem energia trocada (28/11/2026)

- **Energia trocada**: com a foto desbotada, o desempate por cor podia tirar da disputa a energia certa (Metal, que é cinza) e marcar outra (Água ou Raios). Agora:
  - a cor só tira da disputa uma energia que não tem como ser a da foto: cores fortes e bem diferentes, ou uma bem colorida contra uma cinza;
  - a cor nunca dá certeza sozinha. Energias quase empatadas (Fogo × Luta, Metal × Metal holo) aparecem em amarelo, com a de cor mais parecida em 1º.
- **Nome confere o desenho**: a Energia Telepática saía como Cyclone Energy, uma energia antiga com um redemoinho parecido em tons de cinza. Agora:
  - quando a certeza do desenho é apertada, o escâner lê o nome antes de marcar;
  - o nome lido vale para qualquer carta que o desenho achou parecida, não só as 8 primeiras;
  - a comparação é pelas palavras que distinguem o nome. "Telepatica" sem acento bate com "Energia Psychic Telepática".
- **2 a 4 vezes mais rápido**:
  - a comparação do desenho deixou de usar uma estrutura lenta;
  - o escâner busca na internet só os dados das 4 cartas mais parecidas;
  - as coleções que só existem em inglês não são mais pedidas em português (dava erro toda vez);
  - o leitor de texto não roda mais nas cartas pequenas de uma página, onde não lia nada.

  Exemplos no computador: página de energias de 9–13 s para ~3 s; Telepática de 4,9 s para 2,1 s.

## v1.14.0 — Todas as coleções e cartas para revisar (28/11/2026)

- **Todas as coleções**: o catálogo em português do TCGdex não tem 95 coleções que existem em inglês, e elas nem apareciam no site. Agora aparecem todas, com o nome em inglês, por exemplo:
  - Neo, Gym e Team Rocket;
  - as EX antigas e Platinum;
  - as promos XY, BW, DP e HGSS;
  - McDonald's, Trainer Kits e My First Battle.

  São 221 coleções no total, 206 delas de carta física.
- **Banco de desenhos com 20.829 cartas** (4.516 a mais). Ficaram de fora só umas 600 cartas que não têm imagem em lugar nenhum (a maioria dos Trainer Kits, McDonald's 2023/2024 e My First Battle).
- **📋 Cartas para revisar**: quando o escâner vê uma carta e não reconhece, ele guarda a foto. Depois é só tocar no 📋 (no escâner ou em ⚙) e:
  - escolher a carta certa entre as parecidas, ou buscar pelo nome, e ela entra na coleção;
  - ou descartar a foto.

  As fotos corrigidas podem ser exportadas em ⚙ (.json) e ajudam a calibrar o reconhecimento.
- **Energias pela cor**: o desenho é comparado em tons de cinza, e as energias básicas de uma mesma série têm o mesmo desenho (só muda o símbolo). Agora o banco guarda a cor de cada energia básica, e a cor da foto desempata Fogo × Água × Planta…

## v1.13.0 — Promos MEP, energias e mais 650 cartas no reconhecimento (28/11/2026)

- **653 cartas novas no banco de desenhos**: o TCGdex não tem imagem delas, então o escâner não as reconhecia. Agora as imagens vêm do pokemontcg.io e do Limitless. Entraram:
  - as promos MEP (como o Mega Dragonite ex 091 e o Slowpoke 086);
  - as energias básicas das coleções de energia SV e ME;
  - as promos SVP, SWSH e SM;
  - o Cofre Brilhante, a Galeria do Treinador, a Galeria Galar e as Lendas Brilhantes/Majestade dos Dragões.

  No teste com as fotos do Mestre, o Dragonite e o Slowpoke passaram a ser marcados com certeza. Na página de energias, as cartas erradas (um Electrode e uma Melony no lugar de energias) sumiram.
- **Cartas que faltam no catálogo em português**: das 112 promos MEP, o TCGdex só tem 80 em português. As outras agora aparecem na coleção com o nome em inglês e podem ser marcadas.
- Gerador do banco (`ferramentas/gerar-assinaturas.js`):
  - busca imagens de outras fontes para as cartas que o TCGdex não tem;
  - ganhou `--so-faltando`, que só acrescenta o que falta no banco;
  - tenta de novo quando a API falha, para nenhuma coleção sumir do banco.

## v1.12.0 — Escâner: carta solta depois da página (28/11/2026)

- **Carta solta depois de uma página**: chegando devagar da página do fichário para uma carta só, o escâner não percebia a troca. Ficava preso na página anterior, mostrando os 9 espaços dela, e nunca lia a carta nova. Agora ele compara a imagem parada com a da última leitura e, se a cena mudou, lê de novo do zero.
- **Nome confirma o desenho**: com a foto inclinada ou com reflexo no bolso, o desenho às vezes põe a carta certa em 1º lugar, mas sem folga, e ela ficava em "?". Agora, se o nome lido na carta for o dessa 1ª carta (e não o de outra parecida), ela é marcada. O número pequeno o leitor quase nunca consegue ler na foto; o nome, sim. Exemplo: Milcery 043/094 de Fogo Fantasmagórico.
- Carta "para confirmar" lida de novo não aparece mais como "Não reconheci".
- **Página mais rápida**: na página, o leitor de texto só roda nas cartas em que o desenho chegou perto. Nas outras ele não ajudava e era o que deixava o "Lendo a carta 1 de 9…" demorado.

## v1.11.1 — Imagens que voltam sozinhas (28/11/2026)

- **Servidor de imagens fora do ar**: quando o servidor de imagens do TCGdex cai (a API continua no ar), as cartas aparecem como o verso azul com o nome e o número. Agora o site avisa que é o servidor, e as cartas continuam sendo marcadas normalmente.
- **As imagens voltam sozinhas**: o site tenta de novo de tempos em tempos (e quando a internet ou a aba voltam). Quando o servidor responde, as imagens entram no lugar do verso sem recarregar a página, e aparece o aviso "as imagens das cartas voltaram".
- Os avisos agora aparecem também por cima do escâner e das outras janelas, e usam a largura da tela em vez de ficarem espremidos.

## v1.11.0 — Cartas gêmeas e carta de perto (24/11/2026)

- **Cartas com o mesmo desenho** (reimpressões em outra coleção, como o Gastly e o Haunter de Fogo Fantasmagórico e de Heróis Excelsos). Antes o site via o empate e não dizia nada. Agora ele reconhece o desenho e escolhe a versão:
  - pelo número impresso;
  - ou pelas outras cartas: as da mesma foto e as que você já tem.

  Se não der para saber, a carta aparece em amarelo com as versões, para você tocar na certa. Cerca de 360 cartas do banco têm uma gêmea assim.
- **Carta de perto conta como uma só**: quando a carta enche a câmera, o site não divide mais em várias, nem sugere cartas que não são. O guia inteiro fica verde (ou amarelo) como um espaço só.
- **Página só vale com pelo menos 2 cartas confirmadas** (ou versos). Se só uma bate, fica só ela, sem "3 não reconheci" inventados.
- Mais rápido quando precisa ler o número da carta: a busca pelo desenho não é refeita.

## v1.10.0 — Câmera sem zoom e guia de enquadramento (23/11/2026)

- **Sem o zoom**: a câmera mostra a imagem inteira, no formato 4:3 do sensor. Antes as bordas eram cortadas e parecia zoom. O site também pede o zoom mínimo e o foco automático contínuo quando o celular deixa.
- **Guia de enquadramento**: 9 espaços desenhados por cima da câmera, no formato de uma página de fichário. Carta solta vai no espaço do meio; página inteira, encaixe nos 9. Depois da leitura, cada espaço fica:
  - **verde**: carta marcada;
  - **amarelo**: carta para confirmar;
  - **cinza**: carta virada (verso).
- **🔄 Ler de novo** foi para baixo, à esquerda, logo acima do painel das cartas, onde o polegar alcança.
- **Não inventa carta**: o palpite só aparece se o desenho for bem parecido **e** ficar na frente das outras opções, ou se o número impresso confirmar. Se não achar nada parecido, não sugere nada.
- **Verso** reconhecido também numa carta solta na frente da câmera, com o aviso "vire a carta".
- **Lê de novo sozinho**: se sobrou carta sem reconhecer e a imagem continua parada, o escâner tenta mais até 2 vezes e junta o que achou. O aviso conta a página inteira, por exemplo "✓ 6 novas · 3 viradas".
- A mesma carta lida de novo não repete no painel.
- O celular baixa o código novo assim que sai versão nova, sem ficar preso na antiga.

## v1.9.1 — Não inventa carta (23/11/2026)

- **Carta virada (verso azul com a Poké Ball)** é reconhecida e pulada, em vez de virar um palpite errado.
- Palpite fraco não aparece em lugar nenhum (câmera e galeria); o aviso diz quantas cartas ficaram sem reconhecer ("2 não reconheci — passe uma por uma").
- Páginas com menos de 9 cartas (ou com cartas viradas) funcionam: a carta de partida é procurada na foto toda, não só no centro.

## v1.9.0 — Escâner mais esperto (23/11/2026)

- As cartas escaneadas **não somem mais**: o painel de baixo acumula tudo o que foi lido na sessão (as mais novas primeiro).
- Botão **✕ Nenhuma** nas opções: tira da lista a carta errada (e desmarca, se tinha marcado).
- Botão **🔄 Ler de novo** no topo da câmera.
- **Detector de foco**: com a imagem tremida ou desfocada, o escâner pede para segurar firme / afastar, em vez de ler errado.
- Uma carta por vez é o normal: só lê várias quando há várias cartas juntas na frente da câmera (régua mais exigente para achar página).
- Ao vivo, palpite fraco não aparece mais (pede para enquadrar de novo).

## v1.8.0 — Um botão só: Escanear (23/11/2026)

- **Escanear** abre direto a câmera — sem janela intermediária, sem escolher modo. Aponte para uma carta solta ou para uma página inteira do fichário: o site descobre sozinho o que é e lê tudo o que aparece.
- Dentro da câmera tem **🖼 Galeria** para mandar fotos (uma ou várias de uma vez), com o mesmo reconhecimento.
- Saíram os botões "1 carta" / "Página 3×3" e a janela de fotos. A opção "Marcar sozinho quando tiver certeza" foi para ⚙.
- Toque numa carta do painel para escolher outra ou desfazer.
- Mais rápido: carta solta na câmera em ~1 s.

## v1.7.0 — Reconhece pelo desenho da carta (23/11/2026)

- 📷 e 🎥 agora reconhecem as cartas **pelo desenho**, como os apps de escâner de verdade: o site compara a arte da carta com um banco de "impressões digitais" de todas as ~15.600 cartas físicas (`dados/assinaturas.txt`, baixado só quando o reconhecimento é usado). A leitura do número entra só para desempatar.
- Funciona até com **cartas em japonês**, quando a arte é a mesma da versão internacional.
- **Foto de página do fichário**: o site acha uma carta, anda pelos bolsos vizinhos (corrigindo a perspectiva) e descobre sozinho se é 1 carta, 2×2 ou 3×3 — sem escolher nada. Na foto real de teste: 7 de 9 marcadas sozinhas, nenhuma errada.
- 🎥 Escâner ganhou o modo **📄 Página 3×3**: uma moldura com 9 bolsos para encaixar a página do fichário; lê as 9 de uma vez e você vira a página.
- Saiu a opção "Cartas na foto": agora é tudo automático.
- Ferramenta `ferramentas/gerar-assinaturas.js` para atualizar o banco quando sair coleção nova.

## v1.6.0 — Reconhecer não conta repetidas (21/11/2026)

- 📷 e 🎥: se a carta reconhecida já está na coleção, só avisa "👍 Você já tem esta" (bipe mais grave) e não aumenta a quantidade.
- O contador do escâner mostra só as cartas **novas**.
- A quantidade de repetidas continua podendo ser ajustada no "i" de cada carta.

## v1.5.0 — Modo escâner (21/11/2026)

- 🎥 **Modo escâner**: a câmera fica aberta e você vai passando as cartas na frente, uma por uma. Quando a carta fica parada dentro da moldura, ela é lida e marcada sozinha, com bipe e vibração. Ideal para dezenas de cartas.
- Não marca a mesma carta duas vezes enquanto ela continua na frente da câmera; passar uma cópia repetida depois conta +1.
- Na dúvida, mostra as opções na própria tela. Tem desfazer, contador de cartas e lanterna 💡 (se o celular tiver).

## v1.4.0 — Várias cartas numa foto só (21/11/2026)

- 📷 agora reconhece **várias cartas na mesma foto**, como uma página inteira do fichário: o site acha o número impresso de cada carta, descobre a grade (2×2, 3×3…) e lê uma por uma.
- Escolha **"Cartas na foto"**: Auto (descobre sozinho), 1, 2, 4 (2×2) ou 9 (3×3), caso o automático erre.
- Cada carta da foto ganha sua própria linha com a miniatura daquele pedaço, e a foto mostra um resumo (marcadas, para confirmar, sem reconhecer).
- Corrigida a imagem da carta reconhecida que aparecia esticada.

## v1.3.0 — Mais rápido, visual temático e menu principal (20/11/2026)

**Mais rápido**
- A lista de coleções fica guardada no aparelho e aparece já na primeira tela (2× mais rápido ao voltar ao site). O catálogo se atualiza sozinho em segundo plano, sem fazer o Mestre esperar.
- Cartas sem imagem em português vão direto na imagem em inglês. Antes o site tentava a portuguesa, dava erro e só depois buscava a inglesa: nessas coleções as cartas aparecem até 6× mais rápido.
- Acabaram os ~100 pedidos de símbolos de coleção que não existem mais no servidor.
- Filtros (Todas/Tenho/Faltam) e a busca dentro da coleção ficaram instantâneos: a grade não é mais remontada.
- As primeiras cartas da tela carregam com prioridade e aparecem esqueletos animados enquanto carrega.
- Abrir um link direto de coleção não espera mais a lista inteira.

**Visual temático**
- Topo estilo Poké Ball, fonte arredondada (Fredoka), fundo com Poké Balls, anéis de progresso em cada coleção, brilho holográfico nas cartas que você tem (no PC) e confete ao completar uma coleção.
- **Tipo favorito** em ⚙: Fogo, Água, Planta, Elétrico, Psíquico… o app muda de cor.
- Tema claro, escuro ou automático.
- No celular: barra de navegação embaixo (Início, Coleções, Escanear, Buscar, Ajustes) e o botão voltar do celular funciona.

**Menu principal**
- Cartão de treinador com nível (de Novato a Mestre Pokémon), cartas únicas, cópias, repetidas e coleções completas.
- Atalhos, lembrete de backup, Continuar colecionando, Quase completas, últimas cartas marcadas, 9 insígnias e lançamentos.
- Guia do colecionador: número da carta, raridades, sigla e marca de regulamento, como guardar e estado de conservação.
- Janela da carta com raridade, tipo, PS, ilustrador, marca de regulamento, se vale em torneios e **preço de referência** (Cardmarket e TCGplayer).

**Catálogo**
- Coleções antigas sem cartas em português no catálogo (Coleção Básica, EX, DP, HGSS…) agora aparecem em inglês, em vez de vazias.
- Coleções do TCG Pocket (digitais) foram para o fim da lista, marcadas como "digital".
- Busca mostra a coleção de cada carta, com as mais novas primeiro.
- 📷: reconhece o nome mesmo quando a leitura vem "grudada" em outras letras.

A coleção e o formato do backup continuam iguais.

## v1.2.0 — Reconhecer cartas por foto (20/11/2026)

- Botão **📷** no topo: tire foto da carta (ou escolha várias fotos da galeria) e eu **reconheço e marco sozinho**.
- Lê o **nome** e o **número impresso** (ex: `025/198`, `TG05/TG30`) direto no navegador, sem enviar a foto para lugar nenhum.
- Quando tem certeza, marca (+1 na quantidade) com botão **↶ Desfazer**; quando fica em dúvida, mostra as cartas parecidas para o Mestre escolher.
- Opção "Marcar sozinho quando tiver certeza" pode ser desligada para sempre confirmar.
- O leitor de texto (~5 MB) só é baixado na primeira vez que a câmera é usada.

## v1.1.0 — Versão para celular (12/11/2026)

- **Gaveta de coleções:** o ☰ abre a lista com fundo escurecido; toque fora ou arraste para a esquerda para fechar.
- **Busca e filtros fixos** no topo enquanto rola a página, com botões maiores.
- **3 cartas por linha** no celular (2 em telas bem pequenas).
- **Segurar o dedo na carta** abre a imagem grande e a quantidade; o botão "i" ficou maior.
- Janelas de detalhes e configurações **sobem de baixo** da tela.
- **Vibração leve** ao marcar uma carta (Android).
- Botão **↑** para voltar ao topo.
- Sem zoom automático no iPhone ao tocar na busca; respeita o notch e a barra de gestos.
- **Instalar como app** na tela inicial (manifesto + ícones).
- Número da versão exibido em ⚙ Configurações.

## v1.0.0 — Primeira versão

- Catálogo de coleções e cartas pela API TCGdex, em português.
- Marcar/desmarcar cartas, quantidade, filtros Todas/Tenho/Faltam e busca.
- Progresso por coleção, backup em JSON (exportar/importar).
