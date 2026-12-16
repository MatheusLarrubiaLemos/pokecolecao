// Gera dados/reserva.txt: de onde puxar a imagem de cada coleção quando o servidor de imagens do TCGdex
// está fora do ar (acontece bastante). A reserva é o pokemontcg.io (images.pokemontcg.io): imagens em inglês
// (o desenho é o mesmo do português), e o navegador pode ler os pixels delas (a conferência fina do escâner
// precisa disso; o Limitless não deixa).
//
//   node ferramentas/gerar-reserva.js
//
// Para cada coleção do catálogo, tenta os nomes possíveis no pokemontcg.io (o mapa PTCG do gerar-assinaturas.js
// e a regra sv01 -> sv1, sv03.5 -> sv3pt5) e o número com ou sem zeros. Só aceita se o DESENHO de cartas da
// coleção bater com o banco (dados/assinaturas.txt): não depende da API deles (que também cai) e não aceita
// coleção trocada. Linha: "coleção<tab>coleção no pokemontcg.io<tab>regra do número" (n = sem zeros, o = igual).
// Rode de novo quando sair coleção nova (depois do gerar-catalogo e do gerar-assinaturas).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');

const RAIZ = path.join(__dirname, '..');
const textoGerador = fs.readFileSync(path.join(__dirname, 'gerar-assinaturas.js'), 'utf8');
const PTCG = Function(`return ${textoGerador.match(/const PTCG = (\{[\s\S]*?\n\});/)[1]}`)();
const catalogo = fs.readFileSync(path.join(RAIZ, 'dados/cartas.txt'), 'utf8').trim().split('\n').map((l) => l.split('\t'));
const banco = new Map();
for (const l of fs.readFileSync(path.join(RAIZ, 'dados/assinaturas.txt'), 'utf8').split('\n')) {
  if (!l || l.startsWith('#')) continue;
  const [id, h] = l.split(' ');
  if (!banco.has(id)) banco.set(id, h);
}
const setDe = (id) => id.slice(0, id.lastIndexOf('-'));
const porSet = new Map();
for (const [id, localId] of catalogo) { if (!banco.has(id)) continue; const s = setDe(id); if (!porSet.has(s)) porSet.set(s, []); porSet.get(s).push({ id, localId }); }

const servidor = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  fs.readFile(path.join(RAIZ, u === '/' ? 'index.html' : u), (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); });
}).listen(0);

(async () => {
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage();
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/index.html`);
  await pagina.waitForFunction(() => typeof assinaturaArte === 'function');
  // distância (bits) entre o desenho da imagem e a impressão do banco; 99 = imagem não existe
  const medir = (url, hex) => pagina.evaluate(async ([url, hex]) => {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = url;
    try { await img.decode(); } catch { return 99; }
    const [ax, ay, aw, ah] = AREA_ARTE, W = img.naturalWidth, H = img.naturalHeight;
    const h = assinaturaArte(img, ax * W, ay * H, aw * W, ah * H);
    const b = [0, 1, 2, 3].map((k) => parseInt(hex.slice(k * 8, k * 8 + 8), 16));
    return distanciaArte(h, b);
  }, [url, hex]);
  const linhas = [], semReserva = [];
  const sets = [...porSet.keys()].filter((s) => !s.startsWith('tcgp') && !/^A\d/.test(s));
  for (const [k, set] of sets.entries()) {
    const cartas = porSet.get(set);
    // 5 cartas espalhadas pela coleção (a 1ª costuma ser holo, com scan diferente entre as fontes)
    const amostra = [0, 0.25, 0.5, 0.75, 1].map((f) => cartas[Math.round(f * (cartas.length - 1))]).filter((c, i, a) => a.indexOf(c) === i);
    const precisa = Math.ceil(amostra.length / 2 + 0.01); // maioria
    const semZero = set.replace(/(\D)0+(\d)/, '$1$2');
    const nomes = [...new Set([PTCG[set], set, semZero.replace('.5', 'pt5'), semZero.replace('.5', '5'), semZero.replace('.', 'pt')].filter(Boolean))];
    let achou = null;
    for (const p of nomes) {
      for (const regra of ['n', 'o']) {
        let bate = 0, falhou = 0;
        for (const c of amostra) {
          const numero = regra === 'n' ? c.localId.replace(/^0+(?=\d)/, '') : c.localId;
          const d = await medir(`https://images.pokemontcg.io/${p}/${encodeURIComponent(numero)}.png`, banco.get(c.id));
          if (d <= 16) bate++; else falhou++;
          if (d === 99 && !bate) break; // nem existe: outro nome/regra
          if (bate >= precisa || amostra.length - falhou < precisa) break;
        }
        if (bate >= precisa) { achou = [p, regra]; break; }
      }
      if (achou) break;
    }
    if (achou) linhas.push(`${set}\t${achou[0]}\t${achou[1]}`); else semReserva.push(set);
    process.stdout.write(`\r${k + 1}/${sets.length} coleções, ${linhas.length} com reserva   `);
  }
  await navegador.close(); servidor.close();
  const cabecalho = '# Imagem reserva (pokemontcg.io) quando o servidor de imagens do TCGdex cai. Gerado por ferramentas/gerar-reserva.js.\n# coleção\tcoleção no pokemontcg.io\tnúmero (n = sem zeros à esquerda, o = igual ao do TCGdex)\n';
  fs.writeFileSync(path.join(RAIZ, 'dados/reserva.txt'), cabecalho + linhas.join('\n') + '\n');
  console.log(`\n${linhas.length} coleções com reserva. Sem reserva (${semReserva.length}): ${semReserva.join(' ')}`);
})();
