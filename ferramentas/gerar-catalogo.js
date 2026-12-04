// Gera dados/cartas.txt: catálogo próprio (id, número, nome e imagem) de todas as cartas físicas, em português.
// O reconhecimento usa esse arquivo para dar nome às cartas sem baixar coleção nenhuma da API
// (antes, cada carta "parecida" puxava a coleção inteira do TCGdex e a leitura ficava lenta).
// Rode de novo junto com o gerar-assinaturas.js, quando sair coleção nova.
//
// Uso (precisa de Node 18+ e do Playwright com Chromium):
//   node ferramentas/gerar-catalogo.js
//
// Formato: uma linha por carta, separada por tab: id, número (localId), nome, imagem.
// Imagem: caminho depois de https://assets.tcgdex.net/ ; vazio = sem imagem no catálogo (o site deduz a do inglês).
//
// Também gera dados/codigos.txt: o código impresso no rodapé das cartas (PFL, MEP, DLR…) e a coleção dele,
// separados por tab. O escâner lê o código e o número no rodapé para saber a carta exata.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const PORTA = 8798;
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.txt': 'text/plain', '.json': 'application/json' };
const servidor = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const arq = path.join(RAIZ, url === '/' ? 'index.html' : url);
  if (!arq.startsWith(RAIZ)) { res.writeHead(403); return res.end(); }
  fs.readFile(arq, (erro, dados) => {
    if (erro) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': tipos[path.extname(arq)] || 'application/octet-stream' });
    res.end(dados);
  });
});

(async () => {
  await new Promise((ok) => servidor.listen(PORTA, '127.0.0.1', ok));
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage();
  await pagina.goto(`http://127.0.0.1:${PORTA}/index.html`);
  await pagina.waitForFunction(() => estado.infoSets.size > 0, null, { timeout: 120000 });
  const linhas = await pagina.evaluate(async () => {
    const sets = [...estado.infoSets.values()].filter((s) => !s.digital);
    const out = [], falhas = [], codigos = [];
    let i = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (i < sets.length) {
        const s = sets[i++];
        let set = null;
        for (let tentativa = 0; tentativa < 4 && !set; tentativa++) { // a API falha às vezes: tenta de novo
          set = await carregarSet(s.id).catch(() => null);
          if (!set) await new Promise((ok) => setTimeout(ok, 1500));
        }
        if (!set) { falhas.push(s.id); continue; }
        const codigo = set.abbreviation?.official;
        if (codigo && /^[A-Z0-9]{2,5}$/i.test(codigo)) codigos.push(`${codigo.toUpperCase()}\t${s.id}`);
        for (const c of set.cards ?? []) {
          const imagem = c.semImagem || !c.image ? '' : c.image.replace(`${ASSETS}/`, '');
          out.push([c.id, c.localId ?? '', (c.name ?? '').replace(/[\t\n]/g, ' '), imagem].join('\t'));
        }
      }
    }));
    return { out, falhas, codigos };
  }).then(({ out, falhas, codigos }) => {
    if (falhas.length) throw new Error(`coleções que não vieram da API (rode de novo): ${falhas.join(', ')}`);
    fs.writeFileSync(path.join(RAIZ, 'dados', 'codigos.txt'), codigos.sort().join('\n') + '\n');
    console.log(`pronto: dados/codigos.txt com ${codigos.length} coleções`);
    return out;
  });
  linhas.sort();
  fs.writeFileSync(path.join(RAIZ, 'dados', 'cartas.txt'), linhas.join('\n') + '\n');
  console.log(`pronto: dados/cartas.txt com ${linhas.length} cartas`);
  await navegador.close();
  servidor.close();
})();
