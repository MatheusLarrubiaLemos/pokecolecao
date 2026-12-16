// Teste do escâner com fotos simuladas: carta no plástico, holo, dourada, reflexos espalhados pela carta,
// carta torta, luz amarela, ruído e JPEG. Roda o reconhecimento DE VERDADE do site (reconhecerImagem) no
// Chromium e conta quantas cartas ele marca certo, quantas marca errado e quantas deixa em dúvida.
//
//   node ferramentas/testar-escaner.js [--cartas 120] [--paginas 20] [--comparar v1.18.0] [--fora] [--lento]
//     --comparar REF   roda também o app.js de outra versão (git) com as mesmas fotos
//     --fora           tira do banco as cartas fotografadas (e as gêmeas): mede se o escâner "inventa" carta
//     --lento          CPU 6× mais lenta (celular) nas primeiras fotos, para medir o tempo
//     --cache PASTA    onde guardar as imagens (padrão: pasta temporária); sem internet, usa o que tiver
//
// As imagens vêm do TCGdex (assets.tcgdex.net): high para montar a foto, low para a conferência fina do site.
// Usa o Playwright já instalado (require('playwright')).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), { execSync } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const arg = (nome, padrao) => { const i = process.argv.indexOf(`--${nome}`); return i < 0 ? padrao : process.argv[i + 1]; };
const tem = (nome) => process.argv.includes(`--${nome}`);
const N_CARTAS = +arg('cartas', 120), N_PAGINAS = +arg('paginas', 20), COMPARAR = arg('comparar', null);
const CACHE = arg('cache', path.join(os.tmpdir(), 'pokecolecao-teste'));
for (const q of ['high', 'low']) fs.mkdirSync(path.join(CACHE, q), { recursive: true });

// ---- catálogo, banco e sorteio (sempre as mesmas cartas) ----
const catalogo = fs.readFileSync(path.join(RAIZ, 'dados/cartas.txt'), 'utf8').trim().split('\n').map((l) => l.split('\t'));
const imagemDe = new Map(catalogo.map((c) => [c[0], c[3]])), idDaImagem = new Map(catalogo.filter((c) => c[3]).map((c) => [c[3], c[0]]));
const nomeDe = new Map(catalogo.map((c) => [c[0], c[2]]));
const linhasBanco = fs.readFileSync(path.join(RAIZ, 'dados/assinaturas.txt'), 'utf8').split('\n');
const hashOficial = new Map();
for (const l of linhasBanco) { if (!l || l.startsWith('#')) continue; const [id, h] = l.split(' '); if (!hashOficial.has(id)) hashOficial.set(id, [0, 1, 2, 3].map((k) => parseInt(h.slice(k * 8, k * 8 + 8), 16) >>> 0)); }
const bits = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const distancia = (a, b) => bits(a[0] ^ b[0]) + bits(a[1] ^ b[1]) + bits(a[2] ^ b[2]) + bits(a[3] ^ b[3]);
const gemeas = (id) => { const h = hashOficial.get(id), s = new Set([id]); if (h) for (const [o, v] of hashOficial) if (distancia(h, v) <= 6) s.add(o); return s; };
const nomeBase = (s) => (s ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !['ex', 'v', 'vmax', 'vstar', 'gx', 'de'].includes(w)).join(' ');
let semente = 12345; const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
const noCache = (id) => { try { return fs.statSync(path.join(CACHE, 'high', `${id}.webp`)).size > 2000; } catch { return false; } };
let candidatas = catalogo.filter((c) => c[3] && hashOficial.has(c[0]) && !/^(tcgp|A\d)/.test(c[0]));
// com o cache já cheio (ou sem internet: o servidor de imagens do TCGdex cai às vezes), sorteia só entre as que já tem
if (candidatas.filter((c) => noCache(c[0])).length >= 200) candidatas = candidatas.filter((c) => noCache(c[0]));
const sortear = (n) => { const out = new Set(); while (out.size < n) out.add(candidatas[Math.floor(rnd() * candidatas.length)][0]); return [...out]; };
const soltas = sortear(N_CARTAS), paginas = Array.from({ length: N_PAGINAS }, () => sortear(9));
const todas = [...new Set([...soltas, ...paginas.flat()])];

// ---- imagens ----
function baixar(ids, qual) {
  const falta = ids.filter((id) => !fs.existsSync(path.join(CACHE, qual, `${id}.webp`)));
  if (!falta.length) return;
  const lista = path.join(CACHE, `faltam-${qual}.tsv`);
  fs.writeFileSync(lista, falta.map((id) => `${id}\thttps://assets.tcgdex.net/${imagemDe.get(id)}/${qual}.webp`).join('\n') + '\n');
  try { execSync(`xargs -P 16 -L1 sh -c 'curl -sf -o "${path.join(CACHE, qual)}/$0.webp" "$1" || true' < "${lista}"`); } catch { /* sem internet: segue com o que tem */ }
}
baixar(todas, 'high');
const comImagem = (id) => fs.existsSync(path.join(CACHE, 'high', `${id}.webp`)) && fs.statSync(path.join(CACHE, 'high', `${id}.webp`)).size > 2000;

// ---- servidor: o site + as imagens do cache (também no lugar do assets.tcgdex.net) ----
const appAntigo = COMPARAR ? execSync(`git show ${COMPARAR}:app.js`, { cwd: RAIZ, maxBuffer: 1 << 26 }) : null;
let servirAntigo = false, bancoSem = null;
const tipos = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.txt': 'text/plain', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/json' };
const servidor = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const responder = (dados, tipo) => { r.writeHead(200, { 'content-type': tipo, 'access-control-allow-origin': '*' }); r.end(dados); };
  if (u === '/app.js' && servirAntigo) return responder(appAntigo, 'text/javascript');
  if (u === '/dados/assinaturas.txt' && bancoSem) return responder(bancoSem, 'text/plain');
  const img = u.match(/^\/_img\/(high|low)\/(.+)\.webp$/);
  const arquivo = img ? path.join(CACHE, img[1], `${img[2]}.webp`) : path.join(RAIZ, u === '/' ? 'index.html' : u);
  fs.readFile(arquivo, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } responder(d, tipos[path.extname(arquivo)] ?? 'application/octet-stream'); });
}).listen(0);
const porta = () => servidor.address().port;

// ---- no navegador: monta as fotos e chama o reconhecimento ----
function noNavegador() {
  let semente = 1; const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647; const ent = (a, b) => a + (b - a) * rnd();
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function reflexo(ctx, cx, cy, r, f) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255,255,250,${f})`); g.addColorStop(0.5, `rgba(255,255,250,${f * 0.85})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save(); ctx.translate(cx, cy); ctx.scale(ent(1.2, 2.2), ent(0.5, 0.9)); ctx.rotate(ent(-0.8, 0.8)); ctx.translate(-cx, -cy); ctx.fillStyle = g; ctx.fillRect(cx - 3 * r, cy - 3 * r, 6 * r, 6 * r); ctx.restore();
  }
  function faixa(ctx, x, y, larg, ang, f) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, -larg, 0, larg); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,250,${f})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-4000, -larg, 8000, 2 * larg); ctx.restore();
  }
  function plastico(ctx, x, y, w, h) {
    ctx.fillStyle = `rgba(215,220,230,${ent(0.12, 0.3)})`; ctx.fillRect(x, y, w, h);
    const g = ctx.createLinearGradient(x + ent(0, w), y, x + ent(0, w), y + h), p = ent(0.15, 0.7);
    g.addColorStop(Math.max(0, p - 0.15), 'rgba(255,255,255,0)'); g.addColorStop(p, `rgba(255,255,255,${ent(0.2, 0.45)})`); g.addColorStop(Math.min(1, p + 0.15), 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  }
  function holo(ctx, x, y, w, h) {
    const img = ctx.getImageData(x, y, w, h), d = img.data, fase = ent(0, 6), esc = w / 300;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4, t = Math.sin((i * 0.06 + j * 0.035) / esc + fase) * 0.5 + 0.5, s = Math.sin((i * 0.31 + j * 0.27) / esc) * 0.5 + 0.5, al = 0.2 + 0.3 * t * s;
      const cor = [Math.sin(t * 6.28) * 127 + 128, Math.sin(t * 6.28 + 2.1) * 127 + 128, Math.sin(t * 6.28 + 4.2) * 127 + 128];
      for (let c = 0; c < 3; c++) d[k + c] = d[k + c] * (1 - al) + (cor[c] * 0.5 + 128) * al;
    }
    ctx.putImageData(img, x, y);
  }
  function dourada(ctx, x, y, w, h) {
    const img = ctx.getImageData(x, y, w, h), d = img.data, fase = ent(0, 6);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4, L = (0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]) / 255, b = 0.5 + 0.5 * Math.sin((i + j) / w * 5 + fase), v = Math.min(1, L * (0.7 + 0.6 * b));
      d[k] = 255 * Math.min(1, v * 1.05 + 0.08); d[k + 1] = 255 * v * 0.82; d[k + 2] = 255 * v * 0.35;
    }
    ctx.putImageData(img, x, y);
  }
  // desenha uma carta (torta, deslocada) no retângulo [x, y, w, h] e aplica o tipo de carta
  function carta(ctx, img, x, y, w, h, tipo) {
    ctx.save(); ctx.translate(x + w / 2 + ent(-0.02, 0.02) * w, y + h / 2 + ent(-0.02, 0.02) * h); ctx.rotate(ent(-0.05, 0.05)); ctx.transform(1, ent(-0.03, 0.03), 0, 1, 0, 0);
    ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore();
    const [ax, ay, aw, ah] = AREA_ARTE, X = Math.round(x), Y = Math.round(y), W = Math.round(w), H = Math.round(h);
    if (tipo === 'dourada') dourada(ctx, X, Y, W, H);
    if (tipo === 'holo') holo(ctx, Math.round(x + ax * w), Math.round(y + ay * h), Math.round(aw * w), Math.round(ah * h));
  }
  // reflexos espalhados (qualquer lugar da área), com plástico por cima
  function efeitos(ctx, x, y, w, h, cena) {
    if (cena.plastico) plastico(ctx, x, y, w, h);
    const n = cena.reflexos ? Math.round(ent(cena.reflexos[0], cena.reflexos[1])) : 0;
    for (let k = 0; k < n; k++) reflexo(ctx, x + ent(0.02, 0.98) * w, y + ent(0.02, 0.98) * h, ent(cena.grande ? 0.12 : 0.06, cena.grande ? 0.3 : 0.2) * (cena.pagina ? w / 3 : w), ent(0.7, 0.97));
    if (cena.faixa) faixa(ctx, x + ent(0.2, 0.8) * w, y + ent(0.1, 0.9) * h, ent(0.03, 0.08) * w, ent(-1.2, 1.2), ent(0.6, 0.9));
  }
  async function finalizar(c) {
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const tmp = tela(c.width, c.height), t = tmp.getContext('2d'); // luz amarela, exposição, desfoque
    t.filter = `blur(${ent(0.4, 1.4)}px) brightness(${ent(0.8, 1.2)}) sepia(${ent(0, 0.3)})`; t.drawImage(c, 0, 0);
    const im = t.getImageData(0, 0, c.width, c.height), d = im.data, ruido = ent(3, 9);
    for (let i = 0; i < d.length; i += 4) { const nn = (rnd() + rnd() + rnd() - 1.5) * ruido; d[i] += nn; d[i + 1] += nn; d[i + 2] += nn; }
    t.putImageData(im, 0, 0);
    const b = await new Promise((r) => tmp.toBlob(r, 'image/jpeg', 0.75)); const bmp = await createImageBitmap(b);
    ctx.drawImage(bmp, 0, 0); return c;
  }
  const carregar = async (id) => { const i = new Image(); i.src = `/_img/high/${id}.webp`; await i.decode(); return i; };
  function fundo(ctx, W, H) { ctx.fillStyle = '#2a2622'; ctx.fillRect(0, 0, W, H); for (let k = 0; k < 40; k++) { ctx.fillStyle = `rgba(${ent(20, 70)},${ent(20, 60)},${ent(20, 50)},0.5)`; ctx.fillRect(ent(0, W), ent(0, H), ent(20, 200), ent(2, 12)); } }
  // carta solta de perto: enche ~85% da altura de um quadro 4:3
  window.fotoSolta = async (id, cena, s) => {
    semente = s; const img = await carregar(id); const W = 1440, H = 1080, c = tela(W, H), ctx = c.getContext('2d', { willReadFrequently: true });
    fundo(ctx, W, H); const h = H * ent(0.8, 0.92), w = h * 63 / 88, x = (W - w) / 2 + ent(-0.1, 0.1) * W, y = (H - h) / 2;
    carta(ctx, img, x, y, w, h, cena.tipo); efeitos(ctx, x, y, w, h, cena); return finalizar(c);
  };
  // página de fichário 3×3 enchendo a altura do quadro
  window.fotoPagina = async (ids, tipos, cena, s) => {
    semente = s; const W = 1440, H = 1080, c = tela(W, H), ctx = c.getContext('2d', { willReadFrequently: true });
    fundo(ctx, W, H); const ph = H * 0.96, pw = ph * 200 / 279, px = (W - pw) / 2, py = (H - ph) / 2;
    ctx.fillStyle = '#15171c'; ctx.fillRect(px, py, pw, ph);
    const cw = pw * 0.3, ch = cw * 88 / 63, gx = (pw - 3 * cw) / 4, gy = (ph - 3 * ch) / 4;
    for (let k = 0; k < 9; k++) { const img = await carregar(ids[k]); carta(ctx, img, px + gx + (k % 3) * (cw + gx), py + gy + Math.floor(k / 3) * (ch + gy), cw, ch, tipos[k]); }
    efeitos(ctx, px, py, pw, ph, { ...cena, pagina: true }); return finalizar(c);
  };
  window.reconhecer = async (c) => {
    const t0 = performance.now(); const r = await reconhecerImagem(c); const ms = performance.now() - t0;
    return { ms, lidas: r.map((x) => ({ id: x.notas[0]?.carta.id, certeza: !!x.certeza, regiao: x.regiao ?? null })), sem: r.semReconhecer ?? 0 };
  };
}

const CENAS = {
  limpa: {},
  plastico_reflexos: { plastico: 1, reflexos: [2, 3] },
  holo_plastico_reflexos: { tipo: 'holo', plastico: 1, reflexos: [2, 3] },
  dourada_plastico_reflexos: { tipo: 'dourada', plastico: 1, reflexos: [2, 3] },
  reflexo_forte: { plastico: 1, reflexos: [3, 4], faixa: 1, grande: 1 },
};
const CENAS_PAGINA = { pagina_plastico_reflexos: { plastico: 1, reflexos: [3, 6] }, pagina_reflexo_forte: { plastico: 1, reflexos: [4, 7], faixa: 1, grande: 1 } };

// resultado de uma leitura contra a resposta: certa / versão errada (mesmo Pokémon) / outra carta / dúvida
function julgar(id, lida) {
  if (!lida?.id) return 'nada';
  const ok = gemeas(id).has(lida.id), mesmo = nomeBase(nomeDe.get(id)) === nomeBase(nomeDe.get(lida.id));
  if (!lida.certeza) return ok || mesmo ? 'duvida_certa' : 'duvida_errada';
  return ok ? 'certa' : mesmo ? 'versao' : 'errada';
}

async function rodar(rotulo) {
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage();
  // imagens oficiais do TCGdex vêm do cache (o servidor deles cai às vezes); o resto de fora é bloqueado
  await pagina.route(/^https:\/\/assets\.tcgdex\.net\/(.+)\/(high|low)\.webp/, async (rota) => {
    const [, caminho, qual] = rota.request().url().match(/assets\.tcgdex\.net\/(.+)\/(high|low)\.webp/);
    const id = idDaImagem.get(caminho), arq = id && path.join(CACHE, qual, `${id}.webp`);
    if (id && !fs.existsSync(arq)) baixar([id], qual);
    if (arq && fs.existsSync(arq) && fs.statSync(arq).size > 500) return rota.fulfill({ body: fs.readFileSync(arq), headers: { 'content-type': 'image/webp', 'access-control-allow-origin': '*' } });
    return rota.fulfill({ status: 404, body: '' });
  });
  await pagina.route(/^https?:\/\/(?!localhost|127\.0\.0\.1|api\.tcgdex\.net|assets\.tcgdex\.net)/, (r) => r.abort());
  await pagina.goto(`http://127.0.0.1:${porta()}/index.html`);
  await pagina.waitForFunction(() => typeof reconhecerImagem === 'function');
  await pagina.addScriptTag({ content: `(${noNavegador})()` });
  const placar = {}, tempos = [];
  const somar = (cena, j) => { placar[cena] ??= {}; placar[cena][j] = (placar[cena][j] ?? 0) + 1; };
  const versao = await pagina.evaluate(() => VERSAO);
  console.error(`[${rotulo}] v${versao}: ${soltas.length} cartas soltas, ${paginas.length} páginas`);
  if (tem('lento')) { const cdp = await pagina.context().newCDPSession(pagina); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 }); }
  let n = 0;
  for (const [cena, opc] of Object.entries(CENAS)) for (const [k, id] of soltas.entries()) {
    if (!comImagem(id)) continue;
    if (tem('lento') && n++ >= 10) break;
    const r = await pagina.evaluate(async ([id, opc, s]) => window.reconhecer(await window.fotoSolta(id, opc, s)), [id, opc, 1000 + k * 37 + cena.length]);
    tempos.push(r.ms);
    // carta solta: vale a leitura que achou (a 1ª); mais de uma = escâner dividiu a carta (conta a melhor)
    const j = r.lidas.map((l) => julgar(id, l)).sort((a, b) => ['certa', 'versao', 'errada', 'duvida_certa', 'duvida_errada', 'nada'].indexOf(a) - ['certa', 'versao', 'errada', 'duvida_certa', 'duvida_errada', 'nada'].indexOf(b))[0] ?? 'nada';
    somar(cena, j);
  }
  if (!tem('lento')) for (const [cena, opc] of Object.entries(CENAS_PAGINA)) for (const [k, ids] of paginas.entries()) {
    if (!ids.every(comImagem)) continue;
    const tipos = ids.map((_, i) => ['', '', 'holo', '', 'dourada', '', 'holo', '', ''][(i + k) % 9]);
    const r = await pagina.evaluate(async ([ids, tipos, opc, s]) => window.reconhecer(await window.fotoPagina(ids, tipos, opc, s)), [ids, tipos, opc, 5000 + k * 53 + cena.length]);
    tempos.push(r.ms);
    // cada lida vai para o bolso (3×3) onde está o centro dela
    const porBolso = new Map();
    for (const l of r.lidas) {
      if (!l.regiao) continue;
      const ph = 0.96, pw = ph * 1080 / 1440 * 200 / 279, px = (1 - pw) / 2, py = 0.02;
      const col = Math.floor((l.regiao.x + l.regiao.w / 2 - px) / pw * 3), lin = Math.floor((l.regiao.y + l.regiao.h / 2 - py) / ph * 3);
      if (col >= 0 && col < 3 && lin >= 0 && lin < 3) porBolso.set(lin * 3 + col, l);
    }
    for (let b = 0; b < 9; b++) somar(cena, julgar(ids[b], porBolso.get(b)));
  }
  await navegador.close();
  tempos.sort((a, b) => a - b);
  return { versao, placar, tempo: { mediana: tempos[tempos.length >> 1], p90: tempos[Math.floor(tempos.length * 0.9)] } };
}

(async () => {
  if (tem('fora')) { // tira do banco as cartas fotografadas e as gêmeas delas
    const fora = new Set(todas.flatMap((id) => [...gemeas(id)]));
    bancoSem = linhasBanco.filter((l) => !fora.has(l.split(' ')[0])).join('\n');
  }
  const resultados = [];
  if (COMPARAR) { servirAntigo = true; resultados.push(await rodar(COMPARAR)); servirAntigo = false; }
  resultados.push(await rodar('atual'));
  servidor.close();
  const col = ['certa', 'versao', 'errada', 'duvida_certa', 'duvida_errada', 'nada'];
  console.log(tem('fora') ? '\nCARTAS FORA DO BANCO: o certo é NÃO marcar nada ("versao"/"errada" = inventou)' : '');
  console.log(`${'cena'.padEnd(28)} versão  ${col.map((c) => c.padStart(13)).join('')}`);
  for (const cena of Object.keys(resultados[0].placar)) for (const r of resultados) console.log(`${cena.padEnd(28)} ${r.versao.padEnd(7)} ${col.map((c) => String(r.placar[cena]?.[c] ?? 0).padStart(13)).join('')}`);
  for (const r of resultados) console.log(`tempo v${r.versao}${tem('lento') ? ' (CPU 6× mais lenta)' : ''}: mediana ${(r.tempo.mediana / 1000).toFixed(2)} s, 90% até ${(r.tempo.p90 / 1000).toFixed(2)} s`);
  console.log('certa = marcou a carta certa · versao = marcou outra versão do mesmo Pokémon · errada = marcou outra carta\nduvida_* = amarela (certa/errada em 1º) · nada = não reconheceu');
})();
