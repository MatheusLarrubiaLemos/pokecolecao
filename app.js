/* PokéColeção TCG
 * Catálogo de cartas: API pública TCGdex (https://tcgdex.dev) — sem chave, com suporte a português.
 * Coleção: salva no navegador (localStorage) + exportar/importar .json.
 */
'use strict';

const VERSAO = '1.19.0'; // atualize também o CHANGELOG.md
const API = 'https://api.tcgdex.net/v2';
const ASSETS = 'https://assets.tcgdex.net';
const CHAVE_COLECAO = 'pokecolecao:colecao';
const CHAVE_CONFIG = 'pokecolecao:config';
const CHAVE_RECENTES = 'pokecolecao:recentes';          // últimas cartas marcadas (menu principal)
const CHAVE_SETS_RECENTES = 'pokecolecao:setsRecentes'; // últimas coleções abertas
const CACHE_DIAS = 3; // catálogo mais velho que isso é atualizado em segundo plano, sem fazer o Mestre esperar
const SERIES_DIGITAIS = new Set(['tcgp']); // TCG Pocket: cartas só do jogo de celular

const TIPOS = [
  { id: 'classico', nome: 'Clássico', emoji: '🔴', c1: '#e3350d', c2: '#ff7043' },
  { id: 'fogo', nome: 'Fogo', emoji: '🔥', c1: '#d9480f', c2: '#f7a440' },
  { id: 'agua', nome: 'Água', emoji: '💧', c1: '#1f6fd1', c2: '#45b4ef' },
  { id: 'planta', nome: 'Planta', emoji: '🌿', c1: '#23864a', c2: '#6cc24a' },
  { id: 'eletrico', nome: 'Elétrico', emoji: '⚡', c1: '#f2b705', c2: '#ffe14d' },
  { id: 'psiquico', nome: 'Psíquico', emoji: '🔮', c1: '#a8307a', c2: '#e86aa9' },
  { id: 'lutador', nome: 'Lutador', emoji: '👊', c1: '#a14a22', c2: '#d9843f' },
  { id: 'sombrio', nome: 'Sombrio', emoji: '🌙', c1: '#2f2a45', c2: '#5d5480' },
  { id: 'metal', nome: 'Metal', emoji: '⚙️', c1: '#56657a', c2: '#9fb0c2' },
  { id: 'dragao', nome: 'Dragão', emoji: '🐉', c1: '#8a6a0c', c2: '#c9a227' },
  { id: 'fada', nome: 'Fada', emoji: '✨', c1: '#c23a82', c2: '#f59cc7' },
];

// Nível do treinador pelo número de cartas diferentes
const NIVEIS = [
  { min: 0, nome: 'Novato' },
  { min: 10, nome: 'Treinador Iniciante' },
  { min: 50, nome: 'Treinador' },
  { min: 150, nome: 'Treinador Ás' },
  { min: 300, nome: 'Líder de Ginásio' },
  { min: 600, nome: 'Elite dos Quatro' },
  { min: 1000, nome: 'Campeão' },
  { min: 2000, nome: 'Mestre Pokémon' },
];

const INSIGNIAS = [
  { emoji: '🌱', nome: 'Primeira carta', dica: 'Marque sua primeira carta', ok: (e) => e.unicas >= 1 },
  { emoji: '📦', nome: '50 cartas', dica: 'Tenha 50 cartas diferentes', ok: (e) => e.unicas >= 50 },
  { emoji: '💯', nome: 'Centena', dica: 'Tenha 100 cartas diferentes', ok: (e) => e.unicas >= 100 },
  { emoji: '🎖️', nome: '500 cartas', dica: 'Tenha 500 cartas diferentes', ok: (e) => e.unicas >= 500 },
  { emoji: '👑', nome: 'Mil cartas', dica: 'Tenha 1.000 cartas diferentes', ok: (e) => e.unicas >= 1000 },
  { emoji: '🏆', nome: 'Coleção completa', dica: 'Complete uma coleção inteira', ok: (e) => e.completas >= 1 },
  { emoji: '🧭', nome: 'Explorador', dica: 'Tenha cartas de 10 coleções', ok: (e) => e.sets >= 10 },
  { emoji: '🔁', nome: 'Trocador', dica: 'Junte 10 cartas repetidas', ok: (e) => e.repetidas >= 10 },
  { emoji: '📸', nome: 'Olho de águia', dica: 'Reconheça uma carta por foto', ok: () => estado.config.fotosReconhecidas >= 1 },
];

const DICAS = [
  'Segure o dedo numa carta (ou toque no <b>i</b>) para ver raridade, preço de referência e quantidade.',
  'Use o filtro <b>Faltam</b> para ver só as cartas que ainda faltam na coleção.',
  'Carta com número maior que o total (ex: 210/198) é uma <b>carta secreta</b>.',
  'Toque em <b>📷</b> e fotografe a carta com boa luz e sem reflexo: eu marco sozinho.',
  'Faça <b>backup</b> de vez em quando: a coleção fica salva só neste aparelho.',
  'No celular, dá para <b>instalar o PokéColeção</b> como app na tela inicial.',
  'Escolha seu <b>tipo favorito</b> em ⚙ e o app muda de cor.',
  'Na busca, aperte <b>Enter</b> para procurar uma carta em todas as coleções.',
];

const POKEBOLA_SVG = '<svg viewBox="0 0 64 64" width="40" height="40" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="#fff"/><path d="M3 32a29 29 0 0 1 58 0z" fill="#ee1515"/><circle cx="32" cy="32" r="29" fill="none" stroke="#1d2030" stroke-width="4"/><path d="M3 32h58" stroke="#1d2030" stroke-width="5"/><circle cx="32" cy="32" r="9.5" fill="#fff" stroke="#1d2030" stroke-width="4"/><circle cx="32" cy="32" r="4" fill="#fff" stroke="#1d2030" stroke-width="2"/></svg>';

// ---------- Estado ----------
const estado = {
  config: { idioma: 'pt', tema: 'auto', tipo: 'classico', ultimoBackup: null, fotosReconhecidas: 0, ...lerJSON(CHAVE_CONFIG, {}) },
  colecao: lerJSON(CHAVE_COLECAO, { versao: 1, cartas: {} }), // cartas: { "sv01-001": { qtd, set } }
  series: [],            // [{ id, name, releaseDate, digital, sets: [...] }] — mais novas primeiro
  infoSets: new Map(),   // setId -> { id, name, logo, cardCount, serieId, serieNome, digital }
  ordemSet: new Map(),   // setId -> posição (0 = lançamento mais novo)
  setAberto: null,       // id da coleção na tela (mesmo enquanto carrega)
  setAtual: null,        // coleção carregada
  resultadoBusca: [],
  termoBusca: '',
  modo: '',              // 'inicio' | 'set' | 'busca' (vazio até a primeira tela abrir)
  filtro: 'todas',
  filtroSets: 'todas',
  cartaModal: null,
};
const cartasConhecidas = new Map(); // id -> carta vista no catálogo (nome, número, imagem)

// ---------- Utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function lerJSON(chave, padrao) {
  try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; }
}
function salvarJSON(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
  catch { avisar('Não consegui salvar no navegador! Exporte um backup.'); return false; }
}
function salvarConfig() { salvarJSON(CHAVE_CONFIG, estado.config); }

function avisar(msg, ms = 2600) {
  const el = $('#aviso');
  // com uma janela aberta (escâner, carta, ⚙), o aviso vai para dentro dela: senão fica escondido atrás
  const pai = [...document.querySelectorAll('dialog[open]')].pop() ?? document.body;
  if (el.parentElement !== pai) pai.append(el);
  el.textContent = msg;
  el.hidden = false;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; // reinicia a animação
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => (el.hidden = true), ms);
}

function setDaCarta(id) { const i = id.lastIndexOf('-'); return i > 0 ? id.slice(0, i) : id; }
function numeroDaCarta(id) { const i = id.lastIndexOf('-'); return i > 0 ? id.slice(i + 1) : ''; }
// Normaliza: minúsculas, sem acento, só letras/números/espaço
function normalizar(t) {
  return (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
const numeroBusca = (t) => String(t ?? '').trim().toLowerCase().replace(/^0+(?=\d)/, '');
const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
// 1234 -> "1.234" (sem Intl: criar formatador na abertura custa caro em celular fraco)
const numero = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const plural = (n, um, varios) => `${numero(n)} ${n === 1 ? um : varios}`;
const porcentagem = (n, total) => (total ? Math.min(100, Math.floor((n / total) * 100)) : 0);
const formatosMoeda = new Map();
function moeda(valor, codigo) {
  try {
    if (!formatosMoeda.has(codigo)) formatosMoeda.set(codigo, new Intl.NumberFormat('pt-BR', { style: 'currency', currency: codigo }));
    return formatosMoeda.get(codigo).format(Number(valor));
  } catch { return `${valor} ${codigo}`; }
}
function vibrar(padrao) { try { navigator.vibrate?.(padrao); } catch { /* sem vibração */ } }

// ---------- Cache do catálogo (IndexedDB) ----------
// Guarda chave -> valor num banco IndexedDB (o catálogo da API, e à parte as cartas para revisar)
function criarKV(nome) {
  let dbp;
  const db = () => dbp ??= new Promise((ok, erro) => {
    const r = indexedDB.open(nome, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
  const op = async (modo, fn) => {
    const d = await db();
    return new Promise((ok, erro) => {
      const tx = d.transaction('kv', modo);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => ok(req?.result);
      tx.onerror = () => erro(tx.error);
    });
  };
  return {
    get: (k) => op('readonly', (s) => s.get(k)).catch(() => undefined),
    set: (k, v) => op('readwrite', (s) => s.put(v, k)).catch(() => {}),
    limpar: () => op('readwrite', (s) => s.clear()).catch(() => {}),
  };
}
const cache = criarKV('pokecolecao-cache');

const baixando = new Map(); // evita baixar a mesma coisa duas vezes ao mesmo tempo
function baixarJSON(url, guardar) {
  if (baixando.has(url)) return baixando.get(url);
  const p = fetch(url)
    .then(async (resp) => {
      if (!resp.ok) throw new Error(`Erro ${resp.status}`);
      const dados = await resp.json();
      if (guardar) cache.set(url, { quando: Date.now(), dados });
      return dados;
    })
    .finally(() => baixando.delete(url));
  baixando.set(url, p);
  return p;
}
const velho = (quando) => Date.now() - quando > CACHE_DIAS * 864e5;

// Responde na hora com o que já está salvo; se estiver velho, atualiza em segundo plano para a próxima vez.
async function api(caminho, { idioma = estado.config.idioma, usarCache = true } = {}) {
  const url = `${API}/${idioma}${caminho}`;
  if (!usarCache) return baixarJSON(url, false);
  const c = await cache.get(url);
  if (c) {
    if (velho(c.quando)) baixarJSON(url, true).catch(() => {});
    return c.dados;
  }
  return baixarJSON(url, true);
}

// ---------- Catálogo ----------
// A lista de coleções (~20 KB) fica no localStorage: lê na hora, e o site abre já com ela desenhada.
// v3: com as coleções que só existem no catálogo em inglês, marcadas (as chaves antigas são apagadas na abertura)
const chaveCatalogo = () => `pokecolecao:catalogo3:${estado.config.idioma}`;
try { for (const v of ['catalogo', 'catalogo2']) for (const l of ['pt', 'en']) localStorage.removeItem(`pokecolecao:${v}:${l}`); } catch { /* sem acesso */ }
function lerCatalogoSalvo() {
  try { return JSON.parse(localStorage.getItem(chaveCatalogo())); } catch { return null; }
}
function salvarCatalogo(series) {
  try { localStorage.setItem(chaveCatalogo(), JSON.stringify({ quando: Date.now(), dados: series })); } catch { /* sem espaço: só não guarda */ }
}

// Baixa todas as séries de uma vez e guarda num pacote só (abrir o site lê 1 item, não 13).
// O catálogo em português não tem ~95 coleções do inglês (Neo, Gym, EX antigas, promos, McDonald's, kits…):
// elas entram do catálogo en, na ordem dele (os IDs são os mesmos), com o nome em inglês.
// usarCache: aproveita respostas já guardadas (ex: primeira abertura depois de atualizar o site).
async function baixarSeries(usarCache = false) {
  const idioma = estado.config.idioma;
  const pegar = async (lingua) => {
    const lista = await api('/series', { usarCache, idioma: lingua });
    return Promise.all(lista.map((s) => api(`/series/${encodeURIComponent(s.id)}`, { usarCache, idioma: lingua }).catch(() => null)));
  };
  const completas = await pegar(idioma);
  const doEn = idioma === 'en' ? [] : await pegar('en').catch(() => [null]);
  const porId = new Map(completas.filter((s) => s?.sets).map((s) => [s.id, s]));
  for (const en of doEn) {
    if (!en?.sets) continue;
    const local = porId.get(en.id);
    const soIngles = (x) => ({ ...x, soIngles: true }); // carregarSet nem pede em português (daria 404 toda vez)
    if (!local) { porId.set(en.id, { ...en, sets: en.sets.map(soIngles) }); continue; }
    const sets = new Map(local.sets.map((x) => [x.id, x]));
    const doIngles = new Set(en.sets.map((x) => x.id));
    porId.set(en.id, { ...local, sets: [...en.sets.map((x) => sets.get(x.id) ?? soIngles(x)), ...local.sets.filter((x) => !doIngles.has(x.id))] });
  }
  const series = [...porId.values()].filter((s) => s.sets.length).map((s) => ({
    id: s.id,
    name: s.name,
    releaseDate: s.releaseDate ?? '',
    digital: SERIES_DIGITAIS.has(s.id),
    sets: s.sets.map(({ id, name, logo, cardCount, soIngles }) => ({ id, name, logo, cardCount, ...(soIngles ? { soIngles } : {}) })),
  }));
  if (!series.length) throw new Error('Catálogo vazio');
  if (!completas.includes(null) && !doEn.includes(null)) salvarCatalogo(series);
  return series;
}

function aplicarSeries(series) {
  // Mais novas primeiro; as digitais (TCG Pocket) vão para o fim
  estado.series = [...series].sort((a, b) => (a.digital - b.digital) || String(b.releaseDate).localeCompare(String(a.releaseDate)));
  estado.infoSets = new Map();
  estado.ordemSet = new Map();
  let ordem = 0;
  for (const serie of estado.series) {
    for (const s of [...serie.sets].reverse()) {
      estado.infoSets.set(s.id, { ...s, serieId: serie.id, serieNome: serie.name, digital: serie.digital });
      estado.ordemSet.set(s.id, ordem++);
    }
  }
  desenharSeries();
  if (estado.modo === 'inicio') desenharInicio();
  else if (estado.modo === 'set') atualizarProgresso();
}

function carregarSeries() {
  const salvo = lerCatalogoSalvo();
  if (salvo?.dados?.length) {
    aplicarSeries(salvo.dados);
    if (velho(salvo.quando)) baixarSeries().then(aplicarSeries).catch(() => {});
    return;
  }
  baixarSeries(true).then(aplicarSeries).catch((e) => {
    console.error(e);
    $('#listaSeries').innerHTML = '<p class="sub vazio-lista">Não consegui carregar as coleções. Verifique a internet.<br><br><button data-recarregar>Tentar de novo</button></p>';
  });
}

// Carrega uma coleção. O que faltar em português é completado com o catálogo em inglês
// (os IDs das cartas são os mesmos): coleções antigas inteiras, imagens que só existem em inglês e cartas
// que o catálogo em português ainda não tem (ex.: das 112 promos MEP, só 80 estão em pt) — essas entram
// com o nome em inglês, na ordem da coleção.
async function carregarSet(setId) {
  const caminho = `/sets/${encodeURIComponent(setId)}`;
  if (estado.config.idioma === 'en') { const set = await api(caminho); return { ...set, cards: set.cards ?? [] }; }
  const soIngles = estado.infoSets.get(setId)?.soIngles;
  const [set, en] = await Promise.all([soIngles ? null : api(caminho).catch(() => null), api(caminho, { idioma: 'en' }).catch(() => null)]);
  const semImagem = (c) => (c.image ? c : { ...c, semImagem: true });
  if (!set && !en) throw new Error('Coleção indisponível');
  if (!set) return { ...en, emIngles: true, cards: (en.cards ?? []).map(semImagem) }; // só existe no catálogo em inglês
  const cartas = set.cards ?? [];
  if (!en) return { ...set, cards: cartas };
  const cartasEn = en.cards ?? [];
  if (!cartas.length) return { ...set, logo: set.logo ?? en.logo, emIngles: cartasEn.length > 0, cards: cartasEn.map(semImagem) };
  const pt = new Map(cartas.map((c) => [c.id, c]));
  const doEn = new Map(cartasEn.map((c) => [c.id, c]));
  const completar = (c) => (c.image ? c : semImagem({ ...c, image: doEn.get(c.id)?.image }));
  const todas = [...cartasEn.map((c) => (pt.has(c.id) ? completar(pt.get(c.id)) : semImagem(c))), ...cartas.filter((c) => !doEn.has(c.id)).map(completar)];
  const info = estado.infoSets.get(setId);
  if (info?.cardCount && todas.length > (info.cardCount.total ?? 0)) info.cardCount = { ...info.cardCount, total: todas.length }; // a lista de coleções conta certo
  return { ...set, cards: todas };
}

async function carregarDetalhe(id) {
  const caminho = `/cards/${encodeURIComponent(id)}`;
  try { return await api(caminho); } catch { return api(caminho, { idioma: 'en' }); }
}

// ---------- Imagens ----------
function urlImagem(carta, qualidade = 'low') {
  if (carta.semImagem) return null;
  let base = carta.image;
  if (!base) {
    // Sem imagem no idioma escolhido: vai direto na versão em inglês (sem pedir o que não existe)
    const setId = setDaCarta(carta.id);
    const serie = estado.infoSets.get(setId)?.serieId ?? estado.setAtual?.serie?.id;
    if (!serie) return null;
    base = `${ASSETS}/en/${serie}/${setId}/${carta.localId ?? numeroDaCarta(carta.id)}`;
  }
  return `${base}/${qualidade}.webp`;
}

// Imagem reserva (pokemontcg.io, em inglês) para quando o servidor de imagens do TCGdex cai — acontece bastante.
// dados/reserva.txt (ferramentas/gerar-reserva.js) diz o nome da coleção lá e como vai o número; cada coleção
// foi conferida pelo desenho. Serve para a grade, o modal e a conferência fina do escâner (o navegador pode ler
// os pixels das imagens de lá).
let reservaPromessa = null, reservaMapa = null;
function carregarReserva() {
  return reservaPromessa ??= fetch(`dados/reserva.txt?v=${VERSAO}`).then((r) => (r.ok ? r.text() : '')).then((t) => {
    const mapa = new Map();
    for (const l of t.split('\n')) {
      if (!l || l.startsWith('#')) continue;
      const [set, outro, regra] = l.trim().split('\t');
      if (set && outro) mapa.set(set, { outro, regra });
    }
    return (reservaMapa = mapa);
  }).catch(() => { reservaPromessa = null; return new Map(); });
}
function urlReserva(carta, qualidade = 'low') {
  const r = reservaMapa?.get(setDaCarta(carta.id));
  let n = carta.localId ?? numeroDaCarta(carta.id);
  if (!r || n == null) return null;
  n = String(n);
  if (r.regra === 'n') n = n.replace(/^0+(?=\d)/, '');
  return `https://images.pokemontcg.io/${r.outro}/${encodeURIComponent(n)}${qualidade === 'high' ? '_hires' : ''}.png`;
}

carregarReserva();

// Mesma imagem na versão em inglês (null se já é a inglesa ou não é do TCGdex)
function urlEmIngles(src) {
  const url = new URL(src, location.href);
  const partes = url.pathname.split('/');
  if (url.host !== 'assets.tcgdex.net' || !partes[1] || partes[1] === 'en') return null;
  partes[1] = 'en';
  url.pathname = partes.join('/');
  return url.href;
}

// Se a imagem falhar, tenta a versão em inglês; se nem assim, mostra um verso estilizado com o nome
// (e tenta de novo mais tarde: às vezes é o servidor de imagens que caiu).
function prepararImagem(img, carta, opcoes = {}) {
  img.onload = imagemCarregou;
  img.onerror = () => {
    const en = urlEmIngles(img.src);
    if (en) { img.src = en; return; }
    // TCGdex fora do ar (ou sem a imagem): tenta o pokemontcg.io antes de mostrar o verso
    const reserva = !img.dataset.reserva && urlReserva(carta, /\/high\.webp/.test(img.src) ? 'high' : 'low');
    if (reserva) { img.dataset.reserva = '1'; img.src = reserva; return; }
    img.onerror = null;
    const lugar = criarSemImagem(carta);
    img.replaceWith(lugar);
    imagemFalhou(lugar, carta, opcoes);
  };
}

// ---------- Servidor de imagens fora do ar ----------
// O servidor de imagens do TCGdex (assets.tcgdex.net) às vezes cai inteiro, mesmo com a API no ar.
// As cartas continuam sendo marcadas; as imagens que faltaram são buscadas de novo de tempos em tempos
// (e quando a internet ou a aba voltam) e entram no lugar do verso estilizado sem recarregar.
const imagensFora = { falhasSeguidas: 0, avisado: false, pendentes: new Set(), timer: 0, espera: 15000, tentando: false, ultimaTentativa: 0 };
const ESPERA_IMAGENS_MAX = 5 * 60 * 1000;

function imagemCarregou() {
  imagensFora.falhasSeguidas = 0;
  // uma imagem chegou: talvez o servidor tenha voltado (ou veio do cache — por isso no máximo a cada 10 s)
  if (imagensFora.pendentes.size && Date.now() - imagensFora.ultimaTentativa > 10000) tentarImagensDeNovo();
}

function imagemFalhou(lugar, carta, opcoes) {
  imagensFora.pendentes.add({ lugar, carta, opcoes });
  if (++imagensFora.falhasSeguidas >= 3 && !imagensFora.avisado) {
    imagensFora.avisado = true;
    avisar('🖼 O servidor de imagens do TCGdex está fora do ar. Pode continuar marcando: as imagens voltam sozinhas.', 8000);
  }
  agendarImagensDeNovo();
}

function agendarImagensDeNovo() {
  if (imagensFora.timer || !imagensFora.pendentes.size) return;
  imagensFora.timer = setTimeout(tentarImagensDeNovo, imagensFora.espera);
}

// Carrega uma imagem fora da tela; devolve a URL que funcionou (a original ou a inglesa) ou null
function testarImagem(src) {
  if (!src) return Promise.resolve(null);
  return new Promise((pronto) => {
    const t = new Image();
    t.onload = () => pronto(t.src);
    t.onerror = () => {
      const en = urlEmIngles(t.src);
      if (en) t.src = en; else pronto(null);
    };
    t.src = src;
  });
}

async function tentarImagensDeNovo() {
  clearTimeout(imagensFora.timer);
  imagensFora.timer = 0;
  if (imagensFora.tentando) return;
  for (const p of imagensFora.pendentes) if (!p.lugar.isConnected) imagensFora.pendentes.delete(p); // já saiu da tela
  if (!imagensFora.pendentes.size) return;
  imagensFora.tentando = true;
  imagensFora.ultimaTentativa = Date.now();
  try {
    const trocar = (p, src) => {
      imagensFora.pendentes.delete(p);
      if (!src || !p.lugar.isConnected) return; // com o servidor no ar e ainda falhando: essa imagem não existe
      const img = criarImagemCarta(p.carta, p.opcoes);
      img.src = src;
      p.lugar.replaceWith(img);
    };
    // primeiro umas poucas, para não martelar um servidor que ainda está fora
    const fila = [...imagensFora.pendentes];
    const amostra = fila.slice(0, 3);
    const urls = await Promise.all(amostra.map((p) => testarImagem(urlImagem(p.carta, p.opcoes.qualidade))));
    if (!urls.some(Boolean)) {
      // nenhuma veio: espera mais da próxima vez, e começa por outras (estas podem ser imagens que não existem)
      for (const p of amostra) { imagensFora.pendentes.delete(p); imagensFora.pendentes.add(p); }
      imagensFora.espera = Math.min(imagensFora.espera * 2, ESPERA_IMAGENS_MAX);
      return;
    }
    // voltou!
    imagensFora.espera = 15000;
    imagensFora.falhasSeguidas = 0;
    if (imagensFora.avisado) { imagensFora.avisado = false; avisar('🖼 As imagens das cartas voltaram!'); }
    amostra.forEach((p, i) => trocar(p, urls[i]));
    for (let i = amostra.length; i < fila.length; i += 6) {
      const lote = fila.slice(i, i + 6).filter((p) => p.lugar.isConnected);
      const r = await Promise.all(lote.map((p) => testarImagem(urlImagem(p.carta, p.opcoes.qualidade))));
      lote.forEach((p, j) => trocar(p, r[j]));
    }
  } finally {
    imagensFora.tentando = false;
    agendarImagensDeNovo(); // as que falharam enquanto tentava
  }
}
addEventListener('online', () => tentarImagensDeNovo());
document.addEventListener('visibilitychange', () => { if (!document.hidden) tentarImagensDeNovo(); });

function criarSemImagem(carta) {
  const d = document.createElement('div');
  d.className = 'sem-img';
  d.innerHTML = '<span class="sem-img-bola"></span><b></b><small></small>';
  d.querySelector('b').textContent = carta.name ?? '';
  d.querySelector('small').textContent = `#${carta.localId ?? numeroDaCarta(carta.id ?? '')}`;
  return d;
}

function criarImagemCarta(carta, { qualidade = 'low', prioridade = false } = {}) {
  const src = urlImagem(carta, qualidade);
  if (!src) return criarSemImagem(carta);
  const img = document.createElement('img');
  img.width = 245;
  img.height = 342;
  img.alt = carta.name ?? '';
  img.decoding = 'async';
  if (prioridade) img.fetchPriority = 'high'; // as primeiras da tela chegam antes
  else img.loading = 'lazy';
  prepararImagem(img, carta, { qualidade, prioridade });
  img.src = src;
  return img;
}

// ---------- Coleção ----------
function qtdDe(id) { return estado.colecao.cartas[id]?.qtd ?? 0; }
function salvarColecao() { salvarJSON(CHAVE_COLECAO, estado.colecao); atualizarTotal(); }

function definirQtd(id, qtd, carta = cartasConhecidas.get(id)) {
  const antes = qtdDe(id);
  qtd = Math.max(0, Math.floor(qtd) || 0);
  if (qtd === antes) return;
  const setId = setDaCarta(id);
  if (qtd === 0) delete estado.colecao.cartas[id];
  else estado.colecao.cartas[id] = { qtd, set: setId };
  salvarColecao();
  registrarRecente(id, carta, qtd, qtd > antes);
  atualizarCartaNaGrade(id, qtd > antes);
  atualizarProgresso();
  atualizarItemSet(setId);
  agendarInicio();
  if (antes === 0) verificarColecaoCompleta(setId);
}

function alternar(id) { definirQtd(id, qtdDe(id) > 0 ? 0 : 1); }

function contagemPorSet() {
  const m = new Map();
  for (const [id, c] of Object.entries(estado.colecao.cartas)) {
    const s = c.set ?? setDaCarta(id);
    m.set(s, (m.get(s) ?? 0) + 1);
  }
  return m;
}
function contarDoSet(setId) {
  if (estado.setAtual?.id === setId) return estado.setAtual.cards.reduce((n, c) => n + (qtdDe(c.id) > 0 ? 1 : 0), 0);
  let n = 0;
  for (const [id, c] of Object.entries(estado.colecao.cartas)) if ((c.set ?? setDaCarta(id)) === setId) n++;
  return n;
}
function totalDoSet(setId) {
  if (estado.setAtual?.id === setId && estado.setAtual.cards.length) return estado.setAtual.cards.length;
  return estado.infoSets.get(setId)?.cardCount?.total ?? 0;
}

function registrarRecente(id, carta, qtd, aumentou) {
  const lista = lerJSON(CHAVE_RECENTES, []);
  const resto = Array.isArray(lista) ? lista.filter((r) => r?.id !== id) : [];
  if (qtd === 0) salvarJSON(CHAVE_RECENTES, resto);
  else if (aumentou && carta) {
    const item = { id, name: carta.name, localId: carta.localId ?? null, image: carta.image ?? null, semImagem: !!carta.semImagem };
    salvarJSON(CHAVE_RECENTES, [item, ...resto].slice(0, 20));
  }
}
function recentes() {
  const l = lerJSON(CHAVE_RECENTES, []);
  return Array.isArray(l) ? l.filter((r) => r?.id && qtdDe(r.id) > 0) : [];
}
function lembrarSetRecente(setId) {
  const l = lerJSON(CHAVE_SETS_RECENTES, []);
  salvarJSON(CHAVE_SETS_RECENTES, [setId, ...(Array.isArray(l) ? l : []).filter((s) => s !== setId)].slice(0, 8));
}

function verificarColecaoCompleta(setId) {
  const total = totalDoSet(setId);
  if (!total || contarDoSet(setId) < total) return;
  const nome = estado.infoSets.get(setId)?.name ?? estado.setAtual?.name ?? setId;
  comemorar(`🏆 Parabéns, Mestre! Você completou ${nome}!`);
}

function atualizarTotal() {
  $('#totalGeral').textContent = plural(Object.keys(estado.colecao.cartas).length, 'carta', 'cartas');
}

// ---------- Lateral: coleções ----------
function anel(pct, tam = 28, traco = 4) {
  const r = (tam - traco) / 2, c = 2 * Math.PI * r, meio = tam / 2;
  const p = Math.max(0, Math.min(100, pct));
  return `<svg class="anel${p >= 100 ? ' completo' : ''}" width="${tam}" height="${tam}" viewBox="0 0 ${tam} ${tam}" aria-hidden="true">`
    + `<circle class="anel-fundo" cx="${meio}" cy="${meio}" r="${r}" stroke-width="${traco}"/>`
    + (p > 0 ? `<circle class="anel-valor" cx="${meio}" cy="${meio}" r="${r}" stroke-width="${traco}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - p / 100)).toFixed(2)}" transform="rotate(-90 ${meio} ${meio})"/>` : '')
    + '</svg>';
}

function itemSetHTML(s, n) {
  const total = s.cardCount?.total ?? 0;
  const completo = total > 0 && n >= total;
  return `<button class="item-set${estado.setAberto === s.id ? ' ativo' : ''}${completo ? ' completo' : ''}" data-set="${esc(s.id)}">`
    + `${anel(porcentagem(n, total))}<span class="nome">${esc(s.name)}</span><span class="cont">${completo ? '🏆 ' : ''}${n}/${total || '?'}</span></button>`;
}

// No celular a gaveta começa fechada: a lista (126 coleções) é desenhada quando o navegador estiver
// livre, ou na hora de abrir a gaveta. Assim a primeira tela aparece mais rápido.
let listaDesatualizada = true;
const quandoLivre = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 2000 }) : (f) => setTimeout(f, 300);
function desenharSeries() {
  listaDesatualizada = true;
  if (celular.matches && !$('#lateral').classList.contains('aberta')) {
    if (!desenharSeries.agendado) {
      desenharSeries.agendado = true;
      quandoLivre(() => { desenharSeries.agendado = false; if (listaDesatualizada) desenharSeriesAgora(); });
    }
    return;
  }
  desenharSeriesAgora();
}

function desenharSeriesAgora() {
  if (!estado.series.length) return;
  listaDesatualizada = false;
  const termo = normalizar($('#buscaSet').value);
  const contagem = contagemPorSet();
  const html = [];
  for (const serie of estado.series) {
    const serieBate = termo && normalizar(serie.name).includes(termo);
    const sets = [...serie.sets].reverse().filter((s) => {
      if (termo && !serieBate && !normalizar(s.name).includes(termo) && !normalizar(s.id).includes(termo)) return false;
      const n = contagem.get(s.id) ?? 0, total = s.cardCount?.total ?? 0;
      if (estado.filtroSets === 'comecadas') return n > 0;
      if (estado.filtroSets === 'completas') return total > 0 && n >= total;
      return true;
    });
    if (!sets.length) continue;
    // Tamanho estimado: o navegador só calcula as séries fora da tela quando chegam perto
    html.push(`<section class="serie" style="contain-intrinsic-size:auto ${sets.length * 44 + 44}px"><h3>${esc(serie.name)}${serie.digital ? '<span class="etiqueta">digital</span>' : ''}</h3>`
      + sets.map((s) => itemSetHTML(s, contagem.get(s.id) ?? 0)).join('') + '</section>');
  }
  const vazio = estado.filtroSets === 'comecadas' ? 'Você ainda não começou nenhuma coleção.'
    : estado.filtroSets === 'completas' ? 'Nenhuma coleção completa ainda. Bora, Mestre! 💪' : 'Nenhuma coleção encontrada.';
  $('#listaSeries').innerHTML = html.join('') || `<p class="sub vazio-lista">${vazio}</p>`;
}

function atualizarItemSet(setId) {
  const b = $(`.item-set[data-set="${CSS.escape(setId)}"]`, $('#listaSeries'));
  const s = estado.infoSets.get(setId);
  if (b && s) b.outerHTML = itemSetHTML(s, contarDoSet(setId));
}

function marcarSetAtivo(setId) {
  $$('.item-set.ativo').forEach((b) => b.classList.remove('ativo'));
  if (setId) $(`.item-set[data-set="${CSS.escape(setId)}"]`)?.classList.add('ativo');
}

const celular = matchMedia('(max-width: 760px)');
function abrirMenu() {
  if (!celular.matches) { $('#buscaSet').focus(); return; } // no PC a lista já está à vista
  if (listaDesatualizada) desenharSeriesAgora();
  $('#lateral').classList.add('aberta');
  $('#veu').hidden = false;
  document.body.classList.add('travado');
  atualizarNav();
  $('.item-set.ativo')?.scrollIntoView({ block: 'center' });
}
function fecharMenu() {
  $('#lateral').classList.remove('aberta');
  $('#veu').hidden = true;
  document.body.classList.remove('travado');
  atualizarNav();
}

// ---------- Navegação (o botão "voltar" do celular funciona) ----------
let carregamento = 0; // identifica a tela atual: respostas atrasadas de telas antigas são ignoradas
let abrindo = true;   // primeira tela ao abrir o site (já começa no topo)

// Volta ao topo ao trocar de tela (na abertura não precisa: evita forçar o navegador a calcular a página antes da hora)
function irAoTopo() { if (!abrindo) window.scrollTo({ top: 0 }); }

function irPara(hash) {
  const novo = hash.replace(/^#/, '');
  if (location.hash.replace(/^#/, '') === novo) rota();
  else location.hash = novo;
}

function rota() {
  fecharMenu();
  $$('dialog[open]').forEach((d) => d.close());
  let h = '';
  try { h = decodeURIComponent(location.hash.replace(/^#/, '')); } catch { /* link quebrado: vai para o início */ }
  if (!h || h === 'inicio') mostrarInicio();
  else if (h === 'busca' || h.startsWith('busca=')) abrirBusca(h.slice(6).trim());
  else abrirSet(h);
  atualizarNav();
}

function mostrarTela(qual) {
  $('#telaInicio').hidden = qual !== 'inicio';
  $('#telaCartas').hidden = qual !== 'cartas';
}

function atualizarNav() {
  const menuAberto = $('#lateral').classList.contains('aberta');
  $$('.nav-inferior [data-nav]').forEach((b) => {
    const n = b.dataset.nav;
    const ativo = menuAberto ? n === 'colecoes'
      : (n === 'inicio' && estado.modo === 'inicio') || (n === 'colecoes' && estado.modo === 'set') || (n === 'busca' && estado.modo === 'busca');
    b.classList.toggle('ativo', ativo);
    if (ativo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}

// ---------- Menu principal ----------
function mostrarInicio() {
  carregamento++;
  estado.modo = 'inicio';
  estado.setAtual = null;
  estado.setAberto = null;
  mostrarTela('inicio');
  marcarSetAtivo(null);
  document.title = 'PokéColeção TCG';
  desenharInicio();
  irAoTopo();
}

function agendarInicio() {
  if (estado.modo !== 'inicio') return;
  clearTimeout(agendarInicio.t);
  agendarInicio.t = setTimeout(desenharInicio, 150);
}

function estatisticas() {
  const porSet = contagemPorSet();
  let unicas = 0, copias = 0, repetidas = 0, completas = 0;
  for (const c of Object.values(estado.colecao.cartas)) {
    unicas++;
    copias += c.qtd;
    repetidas += Math.max(0, c.qtd - 1);
  }
  for (const [setId, n] of porSet) {
    const total = estado.infoSets.get(setId)?.cardCount?.total;
    if (total && n >= total) completas++;
  }
  return { unicas, copias, repetidas, completas, porSet, sets: porSet.size };
}

function nivel(unicas) {
  let i = NIVEIS.length - 1;
  while (i > 0 && unicas < NIVEIS[i].min) i--;
  const atual = NIVEIS[i], proximo = NIVEIS[i + 1];
  const pct = proximo ? ((unicas - atual.min) / (proximo.min - atual.min)) * 100 : 100;
  return { atual, proximo, pct };
}

function saudacao() {
  const h = new Date().getHours();
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}
const dicaDoDia = () => DICAS[Math.floor(Date.now() / 864e5) % DICAS.length];

function desenharInicio() {
  const e = estatisticas();
  const partes = [cartaoTreinadorHTML(e), acoesRapidasHTML(), alertaBackupHTML(e)];
  if (!e.unicas) partes.push(primeirosPassosHTML());
  else {
    const continuar = idsContinuar(e);
    const colunas = continuarHTML(e, continuar) + quaseCompletasHTML(e, continuar);
    if (colunas) partes.push(`<div class="inicio-colunas">${colunas}</div>`);
    partes.push(ultimasCartasHTML());
  }
  partes.push(insigniasHTML(e), lancamentosHTML(e));
  const alvo = $('#inicioDinamico');
  alvo.innerHTML = partes.filter(Boolean).join('');
  // Imagens das últimas cartas (com troca para inglês ou verso, se faltar)
  const porId = new Map(recentes().map((r) => [r.id, r]));
  $$('.mini-carta', alvo).forEach((b) => {
    const r = porId.get(b.dataset.carta);
    if (r) b.prepend(criarImagemCarta(r));
  });
}

function cartaoTreinadorHTML(e) {
  const nv = nivel(e.unicas);
  const tipo = TIPOS.find((t) => t.id === estado.config.tipo) ?? TIPOS[0];
  return `<section class="cartao-treinador">
    <div class="ct-topo">
      <div class="ct-avatar" title="Tipo favorito: ${esc(tipo.nome)}">${tipo.id === 'classico' ? POKEBOLA_SVG : tipo.emoji}</div>
      <div class="ct-nome">
        <p class="ct-saudacao">${saudacao()}, Mestre!</p>
        <h2>${esc(nv.atual.nome)}</h2>
      </div>
    </div>
    <div class="ct-nivel">
      <div class="barra-nivel" role="progressbar" aria-label="Progresso de nível" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(nv.pct)}"><div style="width:${nv.pct.toFixed(1)}%"></div></div>
      <p>${nv.proximo ? `Faltam <b>${numero(nv.proximo.min - e.unicas)}</b> cartas para virar <b>${esc(nv.proximo.nome)}</b>` : 'Nível máximo! Você é uma lenda. 👑'}</p>
    </div>
    <div class="ct-stats">
      <div><b>${numero(e.unicas)}</b><span>únicas</span></div>
      <div><b>${numero(e.copias)}</b><span>cópias</span></div>
      <div><b>${numero(e.repetidas)}</b><span>repetidas</span></div>
      <div><b>${numero(e.completas)}</b><span>completas</span></div>
    </div>
    <p class="ct-dica">💡 ${dicaDoDia()}</p>
  </section>`;
}

function acoesRapidasHTML() {
  const n = estado.infoSets.size;
  return `<section class="acoes-rapidas">
    <button data-acao="foto"><span class="ar-icone">📷</span><b>Escanear</b><small>marcar por foto</small></button>
    <button data-acao="colecoes"><span class="ar-icone">📚</span><b>Coleções</b><small>${n ? `${n} no catálogo` : 'ver todas'}</small></button>
    <button data-acao="backup"><span class="ar-icone">💾</span><b>Backup</b><small>salvar coleção</small></button>
  </section>`;
}

function alertaBackupHTML(e) {
  if (e.unicas < 10) return '';
  const ultimo = estado.config.ultimoBackup;
  const dias = ultimo ? (Date.now() - new Date(ultimo)) / 864e5 : Infinity;
  if (dias < 30) return '';
  return `<section class="alerta" role="note"><span>💾</span><div><b>Faça um backup, Mestre!</b>
    <p>${plural(e.unicas, 'carta está salva', 'cartas estão salvas')} só neste aparelho. ${ultimo ? `Último backup: ${dataBR(ultimo)}.` : 'Você ainda não fez nenhum.'}</p></div>
    <button data-acao="backup">Fazer agora</button></section>`;
}

function primeirosPassosHTML() {
  return `<section class="bloco primeiros-passos"><h3>🚀 Comece sua jornada, Mestre</h3><ol>
    <li><b>Escolha uma coleção</b> em 📚 Coleções.</li>
    <li><b>Toque nas cartas</b> que você tem: elas ficam coloridas com ✓.</li>
    <li>Ou use <b>📷 Escanear</b> e fotografe suas cartas, que eu marco sozinho.</li>
  </ol></section>`;
}

function miniSetHTML(setId, n) {
  const s = estado.infoSets.get(setId);
  if (!s) return '';
  const total = s.cardCount?.total ?? 0;
  const pct = porcentagem(n, total);
  const status = total && n >= total ? '🏆 completa' : `faltam ${numero(Math.max(0, total - n))}`;
  return `<button class="mini-set" data-set="${esc(setId)}">${anel(pct, 42, 5)}`
    + `<span class="ms-textos"><b>${esc(s.name)}</b><small>${numero(n)}/${numero(total)} · ${status}</small></span><span class="ms-pct">${pct}%</span></button>`;
}

// Últimas coleções abertas (ou, se nenhuma, as que têm mais cartas)
function idsContinuar(e) {
  const salvos = lerJSON(CHAVE_SETS_RECENTES, []);
  let ids = (Array.isArray(salvos) ? salvos : []).filter((id) => estado.infoSets.has(id));
  if (!ids.length) ids = [...e.porSet].sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => estado.infoSets.has(id));
  return ids.slice(0, 4);
}

function continuarHTML(e, ids) {
  if (!ids.length) return '';
  return `<section class="bloco"><h3>🕹️ Continuar colecionando</h3>${ids.map((id) => miniSetHTML(id, e.porSet.get(id) ?? 0)).join('')}</section>`;
}

// Coleções com pelo menos metade das cartas, ainda incompletas (sem repetir as do "Continuar")
function quaseCompletasHTML(e, jaMostradas) {
  const lista = [...e.porSet]
    .map(([id, n]) => ({ id, n, total: estado.infoSets.get(id)?.cardCount?.total ?? 0 }))
    .filter((x) => x.total && x.n < x.total && x.n / x.total >= 0.5 && !jaMostradas.includes(x.id))
    .sort((a, b) => b.n / b.total - a.n / a.total || (a.total - a.n) - (b.total - b.n))
    .slice(0, 4);
  if (!lista.length) return '';
  return `<section class="bloco"><h3>🎯 Quase completas</h3>${lista.map((x) => miniSetHTML(x.id, x.n)).join('')}</section>`;
}

function ultimasCartasHTML() {
  const lista = recentes().slice(0, 12);
  if (!lista.length) return '';
  return `<section class="bloco"><h3>🆕 Últimas cartas marcadas</h3><div class="fileira-cartas">`
    + lista.map((r) => `<button class="mini-carta" data-carta="${esc(r.id)}" title="${esc(r.name)}"><span>${esc(r.name)}</span></button>`).join('')
    + '</div></section>';
}

function insigniasHTML(e) {
  const ganhas = INSIGNIAS.filter((i) => i.ok(e)).length;
  return `<section class="bloco"><h3>🎖️ Insígnias <span class="contador">${ganhas}/${INSIGNIAS.length}</span></h3><div class="insignias">`
    + INSIGNIAS.map((i) => {
      const ok = i.ok(e);
      return `<div class="insignia${ok ? ' ganha' : ''}" title="${esc(i.dica)}"><span class="ins-icone" aria-hidden="true">${i.emoji}</span><b>${esc(i.nome)}</b><small>${ok ? 'Conquistada!' : esc(i.dica)}</small></div>`;
    }).join('') + '</div></section>';
}

function lancamentosHTML(e) {
  const lista = [];
  for (const serie of estado.series) {
    if (serie.digital) continue;
    for (const s of [...serie.sets].reverse()) if (lista.length < 6) lista.push(s);
    if (lista.length >= 6) break;
  }
  if (!lista.length) return '';
  return `<section class="bloco"><h3>✨ Lançamentos</h3><div class="lancamentos">` + lista.map((s) => {
    const n = e.porSet.get(s.id) ?? 0, total = s.cardCount?.total ?? 0;
    const logo = s.logo ? `<img src="${esc(s.logo)}.webp" alt="" loading="lazy" fetchpriority="low" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'l-bola'}))">` : '<span class="l-bola"></span>';
    return `<button class="lancamento" data-set="${esc(s.id)}">${logo}<b>${esc(s.name)}</b><small>${numero(n)}/${numero(total)} cartas</small></button>`;
  }).join('') + '</div></section>';
}

function acao(qual) {
  if (qual === 'foto') abrirEscaner();
  else if (qual === 'colecoes') abrirMenu();
  else if (qual === 'backup') exportarBackup();
  else if (qual === 'busca') irPara('#busca');
  else if (qual === 'config') abrirConfig();
}

// ---------- Abrir uma coleção ----------
async function abrirSet(setId) {
  const meu = ++carregamento;
  estado.modo = 'set';
  estado.setAberto = setId;
  estado.setAtual = null;
  mostrarTela('cartas');
  marcarSetAtivo(setId);
  const busca = $('#buscaCarta');
  busca.value = '';
  busca.placeholder = celular.matches ? 'Filtrar nesta coleção…' : 'Filtrar nesta coleção (nome ou número) — Enter busca em todas';
  const info = estado.infoSets.get(setId);
  $('#cabecalhoSet').innerHTML = `<div class="cab-info"><div class="cab-textos"><h2>${esc(info?.name ?? 'Carregando…')}</h2><p class="sub">${esc(info?.serieNome ?? '')}</p></div></div>`;
  desenharEsqueleto();
  irAoTopo();
  let set;
  try {
    set = await carregarSet(setId);
  } catch {
    if (meu === carregamento) mostrarErroGrade('Não consegui carregar essa coleção. Verifique a internet e tente de novo.');
    return;
  }
  if (meu !== carregamento) return; // o Mestre já foi para outra tela
  estado.setAtual = set;
  lembrarSetRecente(setId);
  document.title = `${set.name} — PokéColeção`;
  desenharCabecalhoSet();
  desenharGrade(set.cards);
}

function desenharEsqueleto(n = 12) {
  $('#grade').innerHTML = '<div class="esqueleto"></div>'.repeat(n);
  $('#gradeVazia').hidden = true;
}
function mostrarErroGrade(msg) {
  $('#grade').innerHTML = '';
  const v = $('#gradeVazia');
  v.textContent = msg;
  v.hidden = false;
}

function desenharCabecalhoSet() {
  const s = estado.setAtual;
  const total = s.cards.length || s.cardCount?.total || 0;
  const oficiais = s.cardCount?.official ?? 0;
  const secretas = oficiais && total > oficiais ? total - oficiais : 0;
  const detalhes = [s.serie?.name, s.abbreviation?.official, s.releaseDate && `lançada em ${dataBR(s.releaseDate)}`].filter(Boolean);
  $('#cabecalhoSet').innerHTML = `
    <div class="cab-info">
      ${s.logo ? `<img class="logo" src="${esc(s.logo)}.webp" alt="" onerror="this.remove()">` : ''}
      <div class="cab-textos">
        <h2>${esc(s.name)}</h2>
        <p class="sub">${detalhes.map((d) => esc(d)).join(' · ')}</p>
        <p class="sub">${plural(total, 'carta', 'cartas')}${secretas ? ` (${numero(oficiais)} + ${plural(secretas, 'secreta', 'secretas')})` : ''}</p>
      </div>
    </div>
    <div class="cab-progresso">
      <div class="anel-grande" id="anelSet"></div>
      <div><p class="cab-num" id="txtProgresso"></p><p class="sub" id="txtFaltam"></p></div>
    </div>
    <div class="acoes-set">
      <button id="btnMarcarTodas">✓ Marcar todas</button>
      <button id="btnDesmarcarTodas">✕ Desmarcar todas</button>
    </div>
    ${s.emIngles ? '<p class="nota">ℹ️ Esta coleção ainda não tem cartas em português no catálogo, então mostro em inglês. A marcação vale do mesmo jeito.</p>' : ''}`;
  $('#btnMarcarTodas').onclick = () => marcarVarias(true);
  $('#btnDesmarcarTodas').onclick = () => marcarVarias(false);
  atualizarProgresso();
}

function atualizarProgresso() {
  if (estado.modo !== 'set' || !estado.setAtual || !$('#anelSet')) return;
  const s = estado.setAtual;
  const total = s.cards.length || s.cardCount?.total || 0;
  const tenho = contarDoSet(s.id);
  const pct = porcentagem(tenho, total);
  $('#anelSet').innerHTML = `${anel(pct, 72, 8)}<span>${pct}%</span>`;
  $('#txtProgresso').textContent = `${numero(tenho)} de ${numero(total)}`;
  $('#txtFaltam').textContent = total && tenho >= total ? '🏆 Coleção completa!' : `faltam ${numero(total - tenho)}`;
}

function marcarVarias(marcar) {
  const alvo = $$('#grade .carta:not([hidden])').map((el) => el.dataset.id).filter((id) => (marcar ? !qtdDe(id) : qtdDe(id)));
  if (!alvo.length) { avisar(marcar ? 'Todas as cartas visíveis já estão marcadas.' : 'Nenhuma carta visível está marcada.'); return; }
  if (!confirm(`Deseja ${marcar ? 'marcar' : 'desmarcar'} ${alvo.length} cartas visíveis?`)) return;
  for (const id of alvo) {
    if (marcar) estado.colecao.cartas[id] = { qtd: 1, set: setDaCarta(id) };
    else delete estado.colecao.cartas[id];
  }
  salvarColecao();
  $$('#grade .carta').forEach(pintarCarta);
  aplicarFiltro();
  atualizarProgresso();
  atualizarItemSet(estado.setAtual.id);
  if (marcar) verificarColecaoCompleta(estado.setAtual.id);
}

// ---------- Busca em todas as coleções ----------
const buscasFeitas = new Map(); // termo -> resultado (só nesta visita)
async function abrirBusca(termo) {
  const meu = ++carregamento;
  estado.modo = 'busca';
  estado.setAtual = null;
  estado.setAberto = null;
  estado.termoBusca = termo;
  mostrarTela('cartas');
  marcarSetAtivo(null);
  const input = $('#buscaCarta');
  input.value = termo;
  input.placeholder = 'Buscar carta: nome (Pikachu) ou código (MEP 115)';
  document.title = termo ? `Busca: ${termo} — PokéColeção` : 'Buscar — PokéColeção';
  const cab = $('#cabecalhoSet');
  cab.innerHTML = '<div class="cab-info"><div class="cab-textos"><h2></h2><p class="sub"></p></div></div>';
  $('h2', cab).textContent = termo ? `🔎 “${termo}”` : '🔎 Buscar cartas';
  $('.sub', cab).textContent = termo ? 'Procurando…' : 'Digite o nome de uma carta (ex: Pikachu) ou o código do canto de baixo dela (ex: MEP 115, PFL 042) e aperte Enter.';
  if (!termo) {
    $('#grade').innerHTML = '';
    $('#gradeVazia').hidden = true;
    setTimeout(() => input.focus(), 60);
    return;
  }
  desenharEsqueleto();
  // "MEP 115", "PFL 042": o código e o número do canto de baixo da carta levam direto a ela
  const peloCodigo = await cartasPeloCodigo(termo).catch(() => []);
  if (meu !== carregamento) return;
  if (peloCodigo.length) {
    estado.resultadoBusca = peloCodigo;
    $('.sub', cab).textContent = `Pelo código do canto de baixo da carta · toque para marcar/desmarcar`;
    desenharGrade(peloCodigo);
    return;
  }
  try {
    const chave = termo.toLowerCase();
    let res = buscasFeitas.get(chave);
    if (!res) {
      res = await api(`/cards?name=${encodeURIComponent(termo)}`, { usarCache: false });
      res = Array.isArray(res) ? res : [];
      buscasFeitas.set(chave, res);
    }
    if (meu !== carregamento) return;
    // Coleções mais novas primeiro
    const ordem = (c) => estado.ordemSet.get(setDaCarta(c.id)) ?? 1e9;
    const lista = [...res].sort((a, b) => ordem(a) - ordem(b));
    estado.resultadoBusca = lista;
    $('.sub', cab).textContent = lista.length
      ? `${plural(lista.length, 'carta encontrada', 'cartas encontradas')} · toque para marcar/desmarcar`
      : 'Nenhuma carta com esse nome. Confira a escrita (os nomes estão em português).';
    desenharGrade(lista);
  } catch {
    if (meu === carregamento) mostrarErroGrade('Erro na busca. Verifique a internet e tente de novo.');
  }
}

// ---------- Grade de cartas ----------
// A grade é montada uma vez; filtros e busca só escondem/mostram (rápido e sem baixar imagens de novo).
function desenharGrade(cartas) {
  const frag = document.createDocumentFragment();
  cartas.forEach((c, i) => {
    cartasConhecidas.set(c.id, c);
    frag.appendChild(criarCarta(c, i < 12));
  });
  $('#grade').replaceChildren(frag);
  aplicarFiltro();
}

function aplicarFiltro() {
  const bruto = estado.modo === 'set' ? $('#buscaCarta').value.trim() : '';
  const termo = normalizar(bruto);
  const termoNum = numeroBusca(bruto);
  let visiveis = 0, total = 0;
  for (const el of $('#grade').children) {
    if (!el.dataset.id) continue;
    total++;
    const qtd = qtdDe(el.dataset.id);
    let mostrar = estado.filtro === 'tenho' ? qtd > 0 : estado.filtro === 'faltam' ? qtd === 0 : true;
    if (mostrar && termo) mostrar = el.dataset.busca.includes(termo) || el.dataset.num === termoNum;
    el.hidden = !mostrar;
    if (mostrar) visiveis++;
  }
  const vazio = $('#gradeVazia');
  if (!total) {
    vazio.hidden = estado.modo !== 'set' || !estado.setAtual;
    vazio.textContent = 'Nenhuma carta nesta coleção ainda.';
    return;
  }
  vazio.hidden = visiveis > 0;
  vazio.textContent = termo ? `Nenhuma carta com “${bruto}” aqui.`
    : estado.filtro === 'tenho' ? 'Você ainda não tem cartas desta lista. Toque numa carta para marcar!'
      : estado.filtro === 'faltam' ? '🏆 Não falta nenhuma, Mestre!' : 'Nenhuma carta aqui.';
}

function criarCarta(c, prioridade = false) {
  const el = document.createElement('div');
  el.className = 'carta';
  el.dataset.id = c.id;
  el.dataset.busca = normalizar(c.name);
  el.dataset.num = numeroBusca(c.localId ?? numeroDaCarta(c.id));
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', `${c.name} #${c.localId ?? ''}`);
  el.tabIndex = 0;

  const moldura = document.createElement('div');
  moldura.className = 'moldura';
  moldura.appendChild(criarImagemCarta(c, { prioridade }));

  const selo = document.createElement('span');
  selo.className = 'selo';

  const info = document.createElement('button');
  info.className = 'info';
  info.textContent = 'i';
  info.title = 'Detalhes, preço e quantidade';
  info.setAttribute('aria-label', `Detalhes de ${c.name}`);
  info.onclick = (e) => { e.stopPropagation(); abrirModalCarta(c); };

  const leg = document.createElement('div');
  leg.className = 'legenda';
  leg.innerHTML = `#${esc(c.localId ?? '')} <b>${esc(c.name)}</b>`;
  if (estado.modo === 'busca') {
    leg.insertAdjacentHTML('beforeend', `<small>${esc(estado.infoSets.get(setDaCarta(c.id))?.name ?? setDaCarta(c.id))}</small>`);
  }

  el.append(moldura, selo, info, leg);
  pintarCarta(el);

  // Segurar o dedo (ou o clique) por meio segundo abre os detalhes
  let tempoSegurar, segurou = false, inicio = null;
  const cancelar = () => clearTimeout(tempoSegurar);
  el.onpointerdown = (e) => {
    if (e.button > 0) return;
    segurou = false; inicio = [e.clientX, e.clientY];
    tempoSegurar = setTimeout(() => { segurou = true; vibrar(30); abrirModalCarta(c); }, 500);
  };
  el.onpointermove = (e) => {
    if (inicio && Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 10) cancelar();
  };
  el.onpointerup = el.onpointerleave = el.onpointercancel = cancelar;
  el.addEventListener('touchend', (e) => { if (segurou) e.preventDefault(); });
  el.oncontextmenu = (e) => e.preventDefault();
  el.onclick = () => {
    if (segurou) { segurou = false; return; }
    vibrar(10);
    alternar(c.id);
  };
  el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(c.id); } };
  return el;
}

function pintarCarta(el) {
  const qtd = qtdDe(el.dataset.id);
  el.classList.toggle('tenho', qtd > 0);
  el.querySelector('.selo').textContent = qtd > 1 ? `×${qtd}` : '✓';
}

function atualizarCartaNaGrade(id, animar = false) {
  const el = $(`.carta[data-id="${CSS.escape(id)}"]`, $('#grade'));
  if (!el) return;
  pintarCarta(el);
  const qtd = qtdDe(id);
  if (animar) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  // Se o filtro esconderia a carta agora, ela sai com uma animação curtinha
  if ((estado.filtro === 'tenho' && !qtd) || (estado.filtro === 'faltam' && qtd)) {
    el.classList.add('saindo');
    setTimeout(() => { el.classList.remove('saindo'); aplicarFiltro(); }, 220);
  }
}

// ---------- Janela da carta ----------
async function abrirModalCarta(c) {
  estado.cartaModal = c;
  cartasConhecidas.set(c.id, c);
  const caixa = $('.mc-img');
  caixa.replaceChildren();
  const baixa = urlImagem(c, 'low');
  if (baixa) {
    const img = document.createElement('img');
    img.alt = c.name;
    img.width = 600;
    img.height = 825;
    prepararImagem(img, c);
    img.src = baixa; // a pequena já está no cache: aparece na hora, e a grande entra quando chegar
    caixa.appendChild(img);
    const grande = new Image();
    grande.onload = () => { if (estado.cartaModal === c && img.isConnected) img.src = grande.src; };
    grande.onerror = () => { if (!grande.src.includes('/en/')) grande.src = grande.src.replace(/(assets\.tcgdex\.net\/)[a-z-]+\//, '$1en/'); };
    grande.src = urlImagem(c, 'high');
  } else {
    caixa.appendChild(criarSemImagem(c));
  }
  $('#mcNome').textContent = c.name;
  const setId = setDaCarta(c.id);
  const info = estado.infoSets.get(setId);
  const oficial = info?.cardCount?.official;
  $('#mcInfo').textContent = `#${c.localId ?? numeroDaCarta(c.id)}${oficial ? `/${oficial}` : ''} · ${info?.name ?? setId}`;
  $('#mcQtd').textContent = qtdDe(c.id);
  $('#mcVerSet').hidden = estado.modo === 'set' && estado.setAberto === setId;
  $('#mcDetalhes').innerHTML = '<p class="sub">Carregando detalhes…</p>';
  const modal = $('#modalCarta');
  modal.abertoEm = Date.now();
  if (!modal.open) modal.showModal();
  try {
    const d = await carregarDetalhe(c.id);
    if (estado.cartaModal === c) $('#mcDetalhes').innerHTML = detalhesHTML(d);
  } catch {
    if (estado.cartaModal === c) $('#mcDetalhes').innerHTML = '<p class="sub">Detalhes indisponíveis agora (sem internet?).</p>';
  }
}

function detalhesHTML(d) {
  const itens = [];
  if (d.rarity) itens.push(['Raridade', d.rarity]);
  const categoria = [d.category, d.trainerType ?? d.energyType, d.stage].filter(Boolean).join(' · ');
  if (categoria) itens.push(['Categoria', categoria]);
  if (d.types?.length) itens.push(['Tipo', d.types.join(', ')]);
  if (d.hp) itens.push(['PS', d.hp]);
  if (d.illustrator) itens.push(['Ilustrador', d.illustrator]);
  if (d.regulationMark) itens.push(['Regulamento', d.regulationMark]);
  if (d.legal) itens.push(['Torneios', `${d.legal.standard ? '✅' : '❌'} Padrão · ${d.legal.expanded ? '✅' : '❌'} Expandido`, true]);
  const lista = itens.map(([k, v, largo]) => `<div${largo ? ' class="largo"' : ''}><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  return (lista ? `<dl class="detalhes">${lista}</dl>` : '') + precosHTML(d.pricing);
}

function precosHTML(p) {
  if (!p) return '';
  const linhas = [];
  const cm = p.cardmarket;
  const valorCm = cm && (cm.trend || cm.avg || cm['trend-holo'] || cm['avg-holo']);
  if (valorCm) linhas.push(['Cardmarket (Europa)', moeda(valorCm, cm.unit || 'EUR')]);
  const tp = p.tcgplayer;
  if (tp) {
    const preferidas = ['normal', 'holofoil', 'reverse-holofoil', '1st-edition-holofoil', '1st-edition-normal', 'unlimited-holofoil'];
    const temPreco = (x) => x && typeof x === 'object' && (x.marketPrice || x.midPrice);
    const v = preferidas.map((k) => tp[k]).find(temPreco) ?? Object.values(tp).find(temPreco);
    if (v) linhas.push(['TCGplayer (EUA)', moeda(v.marketPrice || v.midPrice, tp.unit || 'USD')]);
  }
  if (!linhas.length) return '';
  const quando = cm?.updated || tp?.updated;
  return `<div class="precos"><h4>💰 Preço de referência</h4><ul>${linhas.map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join('')}</ul>`
    + `<p class="sub">Preços do mercado internacional, só para ter uma ideia${quando ? ` (atualizado em ${dataBR(quando)})` : ''}.</p></div>`;
}

$('#mcMais').onclick = () => { const c = estado.cartaModal; definirQtd(c.id, qtdDe(c.id) + 1, c); $('#mcQtd').textContent = qtdDe(c.id); };
$('#mcMenos').onclick = () => { const c = estado.cartaModal; definirQtd(c.id, qtdDe(c.id) - 1, c); $('#mcQtd').textContent = qtdDe(c.id); };
$('#mcVerSet').onclick = () => irPara('#' + encodeURIComponent(setDaCarta(estado.cartaModal.id)));

// ---------- Configurações, aparência e backup ----------
function aplicarAparencia() {
  const html = document.documentElement;
  html.dataset.tipo = estado.config.tipo || 'classico';
  if (estado.config.tema === 'claro' || estado.config.tema === 'escuro') html.dataset.tema = estado.config.tema;
  else delete html.dataset.tema;
  const tipo = TIPOS.find((t) => t.id === estado.config.tipo) ?? TIPOS[0];
  $('meta[name="theme-color"]').setAttribute('content', tipo.c1);
}

function abrirConfig() {
  $('#cfgIdioma').value = estado.config.idioma;
  $('#cfgTema').value = estado.config.tema;
  $('#cfgAutoMarcar').checked = autoMarcar();
  atualizarRevisar();
  desenharTipos();
  const aprendidas = lerAprendizado().filter((x) => x.sinal > 0).length, negadas = lerAprendizado().length - aprendidas;
  $('#txtAprendizado').textContent = aprendidas + negadas ? `Aprendeu neste aparelho: ${plural(aprendidas, 'foto certa', 'fotos certas')} e ${plural(negadas, 'carta que não era', 'cartas que não eram')}.` : 'Ainda não aprendeu nada neste aparelho.';
  $('#txtUltimoBackup').textContent = estado.config.ultimoBackup
    ? `Último backup: ${dataBR(estado.config.ultimoBackup)}.` : 'Você ainda não fez nenhum backup.';
  const m = $('#modalConfig');
  m.abertoEm = Date.now();
  if (!m.open) m.showModal();
}

function desenharTipos() {
  $('#cfgTipos').innerHTML = TIPOS.map((t) => {
    const ativo = t.id === estado.config.tipo;
    const amostra = t.id === 'classico' ? '<span class="amostra amostra-bola"></span>' : `<span class="amostra">${t.emoji}</span>`;
    return `<button class="tipo${ativo ? ' ativo' : ''}" data-escolher-tipo="${t.id}" style="--c1:${t.c1};--c2:${t.c2}" aria-pressed="${ativo}">${amostra}${esc(t.nome)}</button>`;
  }).join('');
}

$('#cfgTipos').onclick = (e) => {
  const b = e.target.closest('[data-escolher-tipo]');
  if (!b) return;
  estado.config.tipo = b.dataset.escolherTipo;
  salvarConfig();
  aplicarAparencia();
  desenharTipos();
  agendarInicio();
  vibrar(10);
};
$('#cfgTema').onchange = (e) => { estado.config.tema = e.target.value; salvarConfig(); aplicarAparencia(); };
$('#cfgAutoMarcar').onchange = (e) => { estado.config.autoMarcar = e.target.checked; salvarConfig(); };
$('#cfgIdioma').onchange = (e) => {
  estado.config.idioma = e.target.value;
  salvarConfig();
  location.hash = '';
  location.reload();
};

function baixarArquivo(nome, texto, tipo = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportarBackup() {
  const dados = { ...estado.colecao, exportadoEm: new Date().toISOString() };
  baixarArquivo(`colecao-pokemon-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(dados, null, 2));
  estado.config.ultimoBackup = new Date().toISOString();
  salvarConfig();
  avisar('Backup exportado! 💾');
  agendarInicio();
  if ($('#modalConfig').open) $('#txtUltimoBackup').textContent = `Último backup: ${dataBR(estado.config.ultimoBackup)}.`;
}
$('#btnExportar').onclick = exportarBackup;

$('#arqImportar').onchange = async (e) => {
  const arq = e.target.files[0];
  if (!arq) return;
  try {
    const dados = JSON.parse(await arq.text());
    if (!dados.cartas || typeof dados.cartas !== 'object') throw new Error('formato');
    const n = Object.keys(dados.cartas).length;
    const juntar = confirm(`Arquivo com ${n} cartas.\n\nOK = JUNTAR com a coleção atual\nCancelar = SUBSTITUIR a coleção atual`);
    if (juntar) {
      for (const [id, c] of Object.entries(dados.cartas)) {
        estado.colecao.cartas[id] = { qtd: Math.max(qtdDe(id), c.qtd ?? 1), set: c.set ?? setDaCarta(id) };
      }
    } else {
      estado.colecao = { versao: 1, cartas: dados.cartas };
    }
    salvarColecao();
    redesenharTudo();
    avisar('Coleção importada!');
  } catch {
    avisar('Arquivo inválido.');
  }
  e.target.value = '';
};

function redesenharTudo() {
  atualizarTotal();
  desenharSeries();
  if (estado.modo === 'inicio') desenharInicio();
  else {
    $$('#grade .carta').forEach(pintarCarta);
    aplicarFiltro();
    atualizarProgresso();
  }
}

$('#btnLimparCache').onclick = async () => {
  for (const chave of Object.keys(localStorage)) if (chave.startsWith('pokecolecao:catalogo:')) localStorage.removeItem(chave);
  await cache.limpar();
  location.reload();
};

// ---------- Comemoração ----------
function comemorar(msg) {
  avisar(msg, 4500);
  vibrar([40, 60, 40]);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const caixa = document.createElement('div');
  caixa.className = 'confete';
  const cores = ['#ee1515', '#ffcb05', '#3b6fd8', '#1f9d55', '#ff7043', '#a8307a', '#ffffff'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = cores[i % cores.length];
    p.style.setProperty('--x', `${(Math.random() - 0.5) * 220}px`);
    p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    p.style.setProperty('--d', `${1.6 + Math.random() * 1.6}s`);
    p.style.animationDelay = `${Math.random() * 0.4}s`;
    caixa.appendChild(p);
  }
  document.body.appendChild(caixa);
  setTimeout(() => caixa.remove(), 4000);
}

// ---------- Reconhecer cartas por foto ----------
// OCR no próprio navegador (Tesseract.js, carregado só quando o Mestre usa a câmera).
// Lê o nome (topo da carta) e o número impresso (ex: "025/198", "TG05/TG30") e cruza com o catálogo.
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const PALAVRAS_IGNORADAS = new Set(['basico', 'basic', 'estagio', 'stage', 'evolui', 'evolves', 'from', 'pokemon',
  'treinador', 'trainer', 'item', 'apoiador', 'supporter', 'estadio', 'stadium', 'energia', 'energy', 'ferramenta',
  'tool', 'the', 'ex', 'gx', 'vmax', 'vstar', 'de', 'do', 'da', 'and',
  // tipos (o TCGdex mistura: "Energia Psychic Telepática"): não distinguem uma carta da outra
  'grass', 'fire', 'water', 'lightning', 'psychic', 'fighting', 'darkness', 'metal', 'fairy', 'dragon', 'colorless',
  'planta', 'fogo', 'agua', 'eletrica', 'eletrico', 'psiquica', 'psiquico', 'luta', 'escuridao', 'fada', 'dragao', 'incolor', 'basica', 'especial']);

let ocrPromessa = null;
let aoProgredirOCR = null;
function prepararOCR() {
  return ocrPromessa ??= (async () => {
    if (!window.Tesseract) {
      await new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = TESSERACT_URL; s.onload = ok;
        s.onerror = () => erro(new Error('Não consegui baixar o leitor de texto.'));
        document.head.appendChild(s);
      });
    }
    const worker = await Tesseract.createWorker('eng', 1, {
      logger: (m) => { if (m.status && m.progress < 1 && !m.status.startsWith('recognizing')) aoProgredirOCR?.(m); },
    });
    await worker.setParameters({ tessedit_pageseg_mode: '11' }); // texto espalhado (cartas têm texto em todo canto)
    return worker;
  })().catch((e) => { ocrPromessa = null; throw e; });
}

function distancia(a, b) {
  if (a === b) return 0;
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(ant[j] + 1, atual[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    ant = atual;
  }
  return ant[b.length];
}
function parecido(a, b) { return a && b ? 1 - distancia(a, b) / Math.max(a.length, b.length) : 0; }

// Quão bem o nome da carta aparece no texto lido (0 a 1), comparando com "janelas" de palavras
function semelhancaNome(nome, palavrasTexto) {
  const alvo = normalizar(nome);
  const n = alvo.split(' ').length;
  let melhor = 0;
  for (let tam = Math.max(1, n - 1); tam <= n + 1; tam++) {
    for (let i = 0; i + tam <= palavrasTexto.length; i++) {
      const janela = palavrasTexto.slice(i, i + tam);
      melhor = Math.max(melhor, parecido(alvo, janela.join(' ')), parecido(alvo.replace(/ /g, ''), janela.join('')));
      if (melhor === 1) return 1;
    }
  }
  return melhor;
}

// Pelas palavras que distinguem o nome (sem "Energia", tipos, "ex"…), cada uma comparada com a palavra lida
// mais parecida: "Energia Psychic Telepática" bate com o "Telepatica" lido mesmo sem as outras palavras.
function semelhancaPalavras(nome, palavrasTexto) {
  const alvo = normalizar(nome).split(' ').filter((w) => w.length >= 5 && !PALAVRAS_IGNORADAS.has(w));
  if (!alvo.length || !palavrasTexto.length) return 0;
  const soma = alvo.reduce((t, w) => t + Math.max(...palavrasTexto.map((p) => parecido(w, p))), 0);
  return (soma / alvo.length) * 0.95;
}

// Procura o nome "escondido" no meio de outras letras: o OCR costuma grudar lixo antes e depois
// (ex: "priidVolcaroniilP"). Compara o nome com cada trecho do mesmo tamanho do texto sem espaços.
function semelhancaDentro(nome, textoJunto) {
  const alvo = normalizar(nome).replace(/ /g, '');
  if (alvo.length < 4 || textoJunto.length < alvo.length) return 0;
  if (textoJunto.includes(alvo)) return 0.95;
  let melhor = 0;
  for (let i = 0; i + alvo.length <= textoJunto.length && melhor < 0.9; i++) {
    melhor = Math.max(melhor, parecido(alvo, textoJunto.slice(i, i + alvo.length)));
  }
  return melhor * 0.95; // um pouco abaixo de achar a palavra certinha
}

// "025" -> "25", "tg05" -> "TG5", "SV-P 012" -> "SVP12"
function normalizarNumero(t) {
  const m = String(t ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^([A-Z]*)0*(\d+)$/);
  return m ? m[1] + m[2] : String(t ?? '').toUpperCase();
}

// Procura "025/198", "TG05/TG30", "GG01/GG70"… (o OCR às vezes troca "/" por "|", "l" ou "I")
function lerNumero(texto) {
  const t = texto.toUpperCase().replace(/[Oo](?=\d)|(?<=\d)[Oo]/g, '0');
  const achados = [];
  const re = /(?:^|[^A-Z0-9])([A-Z]{0,2}\d{1,3})\s*[\/|\\lI]\s*([A-Z]{0,2}\d{2,3})(?![0-9])/g;
  for (const m of t.matchAll(re)) {
    const lido = normalizarNumero(m[1]);
    const total = parseInt(m[2].replace(/^[A-Z]+/, ''), 10);
    const n = parseInt(lido.replace(/^[A-Z]+/, ''), 10);
    if (total >= 10 && total <= 400 && n >= 1 && (n <= total + 150)) achados.push({ numero: lido, total });
  }
  return achados;
}

// Região da foto, em frações (0 a 1). Uma foto pode ter várias cartas: cada uma é uma região.
const FOTO_INTEIRA = { x: 0, y: 0, w: 1, h: 1 };

// Recorta um pedaço de uma região da foto, ampliando e em tons de cinza com contraste esticado
function recortar(bitmap, [x, y, w, h], larguraAlvo, regiao = FOTO_INTEIRA) {
  const sx = (regiao.x + x * regiao.w) * bitmap.width, sy = (regiao.y + y * regiao.h) * bitmap.height;
  const sw = w * regiao.w * bitmap.width, sh = h * regiao.h * bitmap.height;
  const escala = Math.min(3, larguraAlvo / sw);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(sw * escala)); cv.height = Math.max(1, Math.round(sh * escala));
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
    d[i] = g; hist[g]++;
  }
  // estica o contraste ignorando 1% dos extremos
  const corte = (d.length / 4) * 0.01;
  let lo = 0, hi = 255, soma = 0;
  while (lo < 255 && (soma += hist[lo]) < corte) lo++;
  soma = 0;
  while (hi > 0 && (soma += hist[hi]) < corte) hi--;
  const fator = hi > lo ? 255 / (hi - lo) : 1;
  for (let i = 0; i < d.length; i += 4) {
    const g = Math.max(0, Math.min(255, (d[i] - lo) * fator));
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

async function lerCarta(worker, bitmap, regiao = FOTO_INTEIRA) {
  const ler = async (area, largura) => (await worker.recognize(recortar(bitmap, area, largura, regiao), {}, { text: true })).data.text;
  // Só o topo (nome) e o rodapé (número). Ler a carta inteira levava 2/3 do tempo e não ajudava:
  // o nome fica no topo, e o número, quando dá para ler, no rodapé.
  const textoTopo = await ler([0, 0, 1, 0.22], 1400);       // nome
  const textoInteiro = await ler([0, 0.8, 1, 0.2], 1500);   // rodapé: número impresso
  return { textoTopo, textoInteiro, numeros: lerNumero(textoInteiro) };
}

// Códigos impressos das coleções (dados/codigos.txt: "PFL<tab>me02"), gerado com o catálogo.
// O Mestre digita o código e o número do canto de baixo da carta ("MEP 115") e cai na carta exata.
// (Ler isso pela câmera não dá: o OCR não lê nem a imagem oficial — letra minúscula, código numa caixinha escura.)
let codigosPromessa = null;
function carregarCodigos() {
  return codigosPromessa ??= fetch(`dados/codigos.txt?v=${VERSAO}`).then((r) => (r.ok ? r.text() : '')).then((t) => {
    const mapa = new Map();
    for (const l of t.split('\n')) {
      const [codigo, set] = l.trim().split('\t');
      if (codigo && set) (mapa.get(codigo) ?? mapa.set(codigo, []).get(codigo)).push(set);
    }
    return mapa;
  }).catch(() => { codigosPromessa = null; return new Map(); });
}
// Acha "código [idioma] número" no texto digitado ("MEP 115", "pfl042", "PFL PT 042/094"). Devolve [{ codigo, sets, numero }].
// Troca letra por número onde é óbvio (O/0, I/1…): o código é só letras, o número só algarismos.
const PARA_LETRA = { 0: 'O', 1: 'I', 5: 'S', 8: 'B', 2: 'Z', 6: 'G' }, PARA_NUMERO = { O: '0', D: '0', Q: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6' };
async function lerCodigo(texto) {
  const mapa = await carregarCodigos();
  const pedacos = String(texto ?? '').toUpperCase().replace(/[^A-Z0-9/]+/g, ' ').trim().split(' ').filter(Boolean);
  const achados = [];
  for (let i = 0; i < pedacos.length; i++) {
    // o código pode vir grudado no idioma ("MEPPT") ou no número ("PFL042")
    // o código mais comprido que existe ("PFL042": PFL0 não existe, PFL sim)
    let m = null, codigo = null;
    for (const n of [4, 3, 2]) {
      const t = pedacos[i], resto = t.slice(n).match(/^(PT|EN)?(\d{1,3}(?:\/\d{2,3})?)?$/);
      if (t.length < n || !resto) continue;
      const bruto = t.slice(0, n), trocado = [...bruto].map((c) => PARA_LETRA[c] ?? c).join('');
      codigo = mapa.has(bruto) ? bruto : mapa.has(trocado) ? trocado : null;
      if (codigo) { m = [t, bruto, resto[1], resto[2]]; break; }
    }
    if (!m) continue;
    const sets = mapa.get(codigo);
    // o número: grudado no código, ou um dos pedaços seguintes (pulando o idioma e sujeira de 1 letra)
    const candidatos = [m[3], ...pedacos.slice(i + 1, i + 3)].filter(Boolean);
    for (const resto of candidatos) {
      const num = [...resto.split('/')[0]].map((c) => PARA_NUMERO[c] ?? c).join('');
      if (/^\d{1,3}$/.test(num) && +num > 0) { achados.push({ codigo, sets, numero: String(+num) }); break; }
    }
  }
  return achados;
}
// As cartas do código digitado (normalmente uma só). Cada coleção numera de um jeito: 042, 42…
async function cartasPeloCodigo(texto) {
  const cartas = [];
  for (const { sets, numero } of await lerCodigo(texto)) {
    for (const setId of sets) {
      for (const id of new Set([`${setId}-${numero.padStart(3, '0')}`, `${setId}-${numero}`, `${setId}-${numero.padStart(2, '0')}`])) {
        const c = await cartaPorId(id).catch(() => null);
        if (c && !cartas.some((x) => x.id === c.id)) { cartas.push(c); break; }
      }
    }
  }
  return cartas;
}

// Página de fichário (3×3) numa foto: acha a carta do MEIO (varrendo o centro da foto em vários
// tamanhos) e deduz as outras 8 pelo passo do bolso (~5,6% maior que a carta). A perspectiva é
// corrigida depois, na busca fina de cada carta. Devolve as 9 regiões (frações da foto) ou null.
// Cada região que já foi reconhecida aqui leva junto o resultado (`visto`, em pixels da foto), para não procurar de novo.
const JANELA_FORTE = 12; // janela tão parecida com uma carta do banco que dá para parar de varrer a foto
async function acharPagina3x3(bitmap, inicio = null) {
  const banco = await carregarAssinaturas();
  const escala = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const base = document.createElement('canvas');
  base.width = Math.round(bitmap.width * escala); base.height = Math.round(bitmap.height * escala);
  base.getContext('2d', { willReadFrequently: true }).drawImage(bitmap, 0, 0, base.width, base.height);
  const W = base.width, H = base.height, [ax, ay, aw, ah] = AREA_ARTE;
  // resultado da busca (feita na imagem reduzida) com o retângulo em pixels da foto
  const naFoto = (v) => {
    const c = v.slice(), r = v.retangulo;
    c.retangulo = { ...r, x: r.x / escala, y: r.y / escala, w: r.w / escala, h: r.h / escala };
    c.distDe = v.distDe;
    return c;
  };
  const janelas = [];
  // varre do meio da foto para fora (é onde o Mestre põe a página) e para assim que acha uma carta clara
  const passos = (t) => { const out = []; for (let f = 0.5; f >= 0.12 - 1e-9; f -= 0.03) { out.push(f * t); if (f < 0.5) out.push((1 - f) * t); } return out; };
  const ys = passos(H), xs = passos(W);
  varrer: for (const wf of inicio ? [] : [0.2, 0.26, 0.17, 0.23, 0.29, 0.32]) {
    const ch = wf * Math.min(W, H * 0.75) * 88 / 63, cw = ch * 63 / 88;
    const leva = [];
    for (const cy of ys) for (const cx of xs) leva.push({ x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch });
    const menores = await compararJanelas(base, leva.map((j) => [j.x + ax * cw, j.y + ay * ch, aw * cw, ah * ch]), banco, 9);
    for (let i = 0; i < leva.length; i++) {
      janelas.push({ d: menores[i], ...leva[i] });
      if (menores[i] <= JANELA_FORTE) break varrer;
    }
  }
  janelas.sort((a, b) => a.d - b.d);
  let meio = inicio ? { d: 0, x: inicio.x * escala, y: inicio.y * escala, w: inicio.w * escala, h: inicio.h * escala } : null;
  for (const j of inicio ? [] : janelas.slice(0, 6)) {
    const v = await acharPorDesenho(base, j, { amplo: true });
    if (v[0] && (!meio || v[0].dist < meio.d)) meio = { d: v[0].dist, ...v.retangulo, visto: naFoto(v) };
    if (meio && meio.d <= DESENHO_CERTO - 6) break; // já achou uma carta com folga: não precisa das outras janelas
  }
  console.debug('[foto] carta achada na foto:', meio);
  // a melhor janela achada (em pixels da foto): se não for página, pode ser uma carta solta pequena (de longe)
  acharPagina3x3.melhor = meio && !inicio ? { d: meio.d, x: meio.x / escala, y: meio.y / escala, w: meio.w / escala, h: meio.h / escala, visto: meio.visto } : null;
  if (!meio || meio.d > 20) return null; // só parte de uma carta reconhecida com folga
  // Descobre o tamanho da grade andando a partir da carta achada (até 2 bolsos em cada direção).
  // Cada vizinho achado corrige o passo e o tamanho do próximo (a perspectiva muda os dois).
  const cabe = (r) => r.x > -0.15 * r.w && r.y > -0.15 * r.h && r.x + r.w < W + 0.15 * r.w && r.y + r.h < H + 0.15 * r.h;
  // "parece carta": brilho e textura parecidos com os da carta achada (o fundo do fichário é escuro e liso)
  const estatisticas = (r) => { const g = amostra(base, r); let m = 0; for (const v of g) m += v; m /= g.length; return { m, d: variacao(g) }; };
  const ref = estatisticas(meio);
  const pareceCarta = (r) => { const e = estatisticas(r); return e.d >= 0.6 * ref.d && Math.abs(e.m - ref.m) <= 0.3 * ref.m; };
  const refinar = async (r) => {
    if (!cabe(r)) return null;
    const v = await acharPorDesenho(base, r, { amplo: true });
    if (v[0] && v[0].dist <= 24) return { ...v.retangulo, visto: naFoto(v) };
    return pareceCarta(r) ? r : null; // não reconheci, mas tem carta ali
  };
  const seguir = async (dl, dc) => {
    const achados = [];
    let atual = meio, passo = { x: dc * meio.w * 1.056, y: dl * meio.h * 1.057 };
    let cresce = 1; // perspectiva: cartas mais perto da câmera aparecem maiores
    for (let k = 0; k < 2; k++) {
      const w = atual.w * cresce, h = atual.h * cresce;
      const r = await refinar({ x: atual.x + passo.x * cresce - (w - atual.w) * (dc ? 0 : 0.5), y: atual.y + passo.y * cresce - (h - atual.h) * (dl ? 0 : 0.5), w, h });
      if (!r) break;
      cresce = Math.min(1.25, Math.max(0.8, r.h / atual.h));
      passo = { x: r.x - atual.x, y: r.y - atual.y };
      achados.push(r);
      atual = r;
    }
    return achados;
  };
  const esq = await seguir(0, -1), dir = await seguir(0, 1), cima = await seguir(-1, 0), baixo = await seguir(1, 0);
  const colunas = [...esq.reverse(), meio, ...dir].slice(0, 3); // retângulos da linha da carta achada
  const linhas = [...cima.reverse(), meio, ...baixo].slice(0, 3); // retângulos da coluna da carta achada
  console.debug('[foto] grade achada:', `${linhas.length}×${colunas.length}`);
  const regioes = [];
  for (const rl of linhas) for (const rc of colunas) {
    // posição: coluna da linha achada + deslocamento da linha (perspectiva); tamanho proporcional
    const r = { x: rc.x + (rl.x - meio.x), y: rl.y + (rc.y - meio.y), w: rc.w * rl.w / meio.w, h: rl.h * rc.h / meio.h };
    const x = Math.max(0, r.x / W), y = Math.max(0, r.y / H);
    // na linha e na coluna da carta achada, a região É o retângulo já reconhecido: leva o resultado junto
    const visto = rl === meio ? rc.visto : rc === meio ? rl.visto : null;
    regioes.push({ x, y, w: Math.min(1 - x, r.w / W), h: Math.min(1 - y, r.h / H), visto });
  }
  return regioes;
}

// ---------- Impressão digital do desenho da carta ----------
// Como os escâneres de cartas fazem: em vez de ler texto, compara o DESENHO da carta com um banco
// de "impressões digitais" (hash perceptual) de todas as cartas, gerado antes (dados/assinaturas.txt).
// A mesma função gera o banco e lê a foto, para os dois baterem.
const AREA_ARTE = [0.09, 0.105, 0.82, 0.39]; // janela do desenho, em frações da carta (x, y, largura, altura)
const COS_DCT = (() => { const t = new Float32Array(8 * 32); for (let k = 0; k < 8; k++) for (let n = 0; n < 32; n++) t[k * 32 + n] = Math.cos(Math.PI * (n + 0.5) * k / 32); return t; })();

// Canvas pequeno reaproveitado (um por função, para não criar um a cada quadro). O celular pode "perder" o
// desenho de um canvas (pouca memória, aba em segundo plano enquanto o Mestre manda um print): aí ele passa a
// devolver tudo preto e o escâner ficava cego até recarregar a página. Confere a cada uso e cria outro.
function canvasReusado(dono, w, h) {
  if (!dono.ctx || dono.ctx.isContextLost?.()) {
    const cv = document.createElement('canvas');
    dono.ctx = cv.getContext('2d', { willReadFrequently: true });
  }
  const cv = dono.ctx.canvas;
  if (cv.width !== w) cv.width = w;
  if (cv.height !== h) cv.height = h;
  return dono.ctx;
}
function esquecerCanvas() { for (const f of [assinaturaArte, corDaArte, amostra, nitidez, amostraDeCor, amostraFina]) f.ctx = null; }

// fonte: imagem/canvas; [sx, sy, sw, sh]: retângulo da arte em pixels da fonte. Devolve 4 números de 32 bits (pHash + dHash).
function assinaturaArte(fonte, sx, sy, sw, sh) {
  const ctx = canvasReusado(assinaturaArte, 32, 32);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fonte, sx, sy, sw, sh, 0, 0, 32, 32);
  const d = ctx.getImageData(0, 0, 32, 32).data;
  const g = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) g[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
  // pHash: DCT 32×32 só até a frequência 8 (separável), compara com a mediana
  const linhas = new Float32Array(32 * 8);
  for (let y = 0; y < 32; y++) for (let k = 0; k < 8; k++) { let s = 0; for (let x = 0; x < 32; x++) s += g[y * 32 + x] * COS_DCT[k * 32 + x]; linhas[y * 8 + k] = s; }
  const coef = new Float32Array(64);
  for (let ky = 0; ky < 8; ky++) for (let kx = 0; kx < 8; kx++) { let s = 0; for (let y = 0; y < 32; y++) s += linhas[y * 8 + kx] * COS_DCT[ky * 32 + y]; coef[ky * 8 + kx] = s; }
  const ordenados = Array.from(coef.slice(1)).sort((a, b) => a - b);
  const mediana = ordenados[31];
  const h = new Uint32Array(4);
  for (let i = 0; i < 64; i++) if (coef[i] > mediana) h[i >> 5] |= 1 << (i & 31);
  // dHash: 9×8 (médias de blocos) comparando vizinhos
  const m = (cx, cy) => { let s = 0; const x0 = Math.floor(cx * 32 / 9), x1 = Math.floor((cx + 1) * 32 / 9), y0 = cy * 4; for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x1; x++) s += g[y * 32 + x]; return s / ((x1 - x0) * 4); };
  for (let y = 0, i = 0; y < 8; y++) for (let x = 0; x < 8; x++, i++) if (m(x + 1, y) > m(x, y)) h[2 + (i >> 5)] |= 1 << (i & 31);
  return h;
}
// Cor média da janela da arte, em hex RGB. O desenho é comparado em cinza, e as energias de uma série têm
// o mesmo desenho (só muda o símbolo): a cor desempata Fogo × Água × Planta… (o banco guarda a das energias)
function corDaArte(fonte, sx, sy, sw, sh) {
  const ctx = canvasReusado(corDaArte, 16, 16);
  ctx.clearRect(0, 0, 16, 16);
  ctx.drawImage(fonte, sx, sy, sw, sh, 0, 0, 16, 16);
  const d = ctx.getImageData(0, 0, 16, 16).data;
  const soma = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { soma[0] += d[i]; soma[1] += d[i + 1]; soma[2] += d[i + 2]; }
  return soma.map((v) => Math.round(v / (d.length / 4)).toString(16).padStart(2, '0')).join('');
}
// Matiz (0–360), saturação e brilho (0–1) de uma cor hex
function matiz(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min;
  const h = !c ? 0 : max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return { h: h * 60, s: max ? c / max : 0, v: max };
}
// A cor só tira da disputa quando não tem como ser a mesma carta: as duas cores fortes e de matiz bem
// diferente (Fogo × Água), ou uma bem colorida e a outra cinza (Água × Metal). A foto pelo plástico do
// fichário sai desbotada e com o tom da lâmpada, e o holográfico muda a matiz: na dúvida, não tira.
function corIncompativel(foto, banco) {
  const fotoForte = foto.s >= 0.2, bancoForte = banco.s >= 0.35;
  if (fotoForte && bancoForte) { const dh = Math.abs(foto.h - banco.h); return Math.min(dh, 360 - dh) >= 50; }
  if (foto.s < 0.08 && banco.s >= 0.35) return true; // foto cinza, carta bem colorida
  if (foto.s >= 0.3 && banco.s < 0.12) return true;  // foto bem colorida, carta cinza
  return false;
}

const bits = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const distanciaArte = (a, b, i = 0) => bits(a[0] ^ b[i]) + bits(a[1] ^ b[i + 1]) + bits(a[2] ^ b[i + 2]) + bits(a[3] ^ b[i + 3]);

// Contagem de bits por tabela (16 bits de cada vez): é o laço mais quente do site
const BITS16 = (() => { const t = new Uint8Array(65536); for (let i = 1; i < 65536; i++) t[i] = (i & 1) + t[i >> 1]; return t; })();

// Menor distância entre a impressão h e o banco. Filtro rápido: só compara inteira quem tem a 1ª palavra
// (32 bits mais estáveis) com no máximo `filtro` bits diferentes. Se `melhor` (Uint8Array, uma posição por
// carta) vier, guarda nele a menor distância de cada carta.
function maisParecida(h, banco, filtro, melhor = null) {
  const { primeiro: p, hashes: b } = banco, n = p.length, h0 = h[0], h1 = h[1], h2 = h[2], h3 = h[3];
  let menor = 99;
  for (let i = 0; i < n; i++) {
    let v = h0 ^ p[i];
    const d0 = BITS16[v & 0xffff] + BITS16[v >>> 16];
    if (d0 > filtro) continue;
    const j = i * 4;
    v = h1 ^ b[j + 1]; let d = d0 + BITS16[v & 0xffff] + BITS16[v >>> 16];
    v = h2 ^ b[j + 2]; d += BITS16[v & 0xffff] + BITS16[v >>> 16];
    v = h3 ^ b[j + 3]; d += BITS16[v & 0xffff] + BITS16[v >>> 16];
    if (d < menor) menor = d;
    if (melhor && d < melhor[i]) melhor[i] = d;
  }
  return menor;
}

// ---------- Ajudantes (Web Workers): comparam o desenho em paralelo, nos outros núcleos do celular ----------
// A impressão de cada recorte é calculada aqui (rápido); os ajudantes só recebem as impressões (16 bytes cada)
// e varrem o banco, que é a parte pesada. Nada de imagem indo para os ajudantes: copiar a foto para cada um a
// cada leitura enchia a memória do celular. A varredura (maisParecida) é só conta com números inteiros: o
// resultado é igual ao daqui. Sem ajudantes (navegador não deixa, ou um não respondeu), roda tudo aqui.
// No máximo 3: sobra núcleo para a câmera e a tela.
const NUM_AJUDANTES = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
let ajudantesPromessa = null;
function prepararAjudantes(banco) {
  return ajudantesPromessa ??= (async () => {
    if (NUM_AJUDANTES < 2 || typeof Worker === 'undefined') return null;
    const codigo = `
      const BITS16 = (() => { const t = new Uint8Array(65536); for (let i = 1; i < 65536; i++) t[i] = (i & 1) + t[i >> 1]; return t; })();
      ${maisParecida.toString()}
      let banco = null;
      onmessage = ({ data: m }) => {
        if (m.banco) { banco = m.banco; return; }
        const melhor = m.guardar ? new Uint8Array(banco.primeiro.length).fill(99) : null;
        const k = m.impressoes.length / 4, menores = new Uint8Array(k);
        for (let i = 0; i < k; i++) menores[i] = maisParecida(m.impressoes.subarray(i * 4, i * 4 + 4), banco, m.filtro, melhor);
        postMessage({ id: m.id, menores, melhor }, melhor ? [menores.buffer, melhor.buffer] : [menores.buffer]);
      };`;
    const url = URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' }));
    try {
      return Array.from({ length: NUM_AJUDANTES }, () => {
        const w = new Worker(url);
        const espera = new Map();
        w.onmessage = ({ data }) => { espera.get(data.id)?.(data); espera.delete(data.id); };
        w.onerror = () => { for (const ok of espera.values()) ok(null); espera.clear(); };
        w.postMessage({ banco: { primeiro: banco.primeiro, hashes: banco.hashes } });
        return { w, espera };
      });
    } finally { URL.revokeObjectURL(url); }
  })().catch((e) => { console.debug('[foto] sem ajudantes:', e); return null; });
}
let idPedido = 0;
// Manda as impressões para um ajudante; se ele não responder em 5 s (travou, o celular matou), desiste (null)
function pedirAjudante(a, impressoes, filtro, guardar) {
  const id = ++idPedido;
  return new Promise((ok) => {
    const desiste = setTimeout(() => { a.espera.delete(id); ok(null); }, 5000);
    a.espera.set(id, (r) => { clearTimeout(desiste); ok(r); });
    a.w.postMessage({ id, impressoes, filtro, guardar }, [impressoes.buffer]);
  });
}
// Menor distância de cada janela ([sx, sy, sw, sh] em pixels da fonte) para o banco. Se `melhor` vier,
// guarda nele a menor distância de cada carta. Leva grande: a varredura é dividida entre os ajudantes.
async function compararJanelas(fonte, janelas, banco, filtro, melhor = null) {
  const impressoes = new Uint32Array(janelas.length * 4);
  // em fatias, deixando a tela respirar entre elas (num celular lento, tudo de uma vez travava a tela ~0,5 s)
  for (let i = 0; i < janelas.length; i++) {
    const [sx, sy, sw, sh] = janelas[i];
    impressoes.set(assinaturaArte(fonte, sx, sy, sw, sh), i * 4);
    if (i % 150 === 149) await new Promise((ok) => setTimeout(ok, 0));
  }
  const aqui = () => Array.from({ length: janelas.length }, (_, i) => maisParecida(impressoes.subarray(i * 4, i * 4 + 4), banco, filtro, melhor));
  const ajudantes = janelas.length >= 40 && escaner.ajudantesOk !== false ? await prepararAjudantes(banco) : null;
  if (!ajudantes) return aqui();
  const porAjudante = Math.ceil(janelas.length / ajudantes.length);
  const partes = await Promise.all(ajudantes.map((a, k) => {
    const pedaco = impressoes.slice(k * porAjudante * 4, (k + 1) * porAjudante * 4);
    return pedaco.length ? pedirAjudante(a, pedaco, filtro, !!melhor) : { menores: [], melhor: null };
  }));
  if (partes.some((x) => !x)) { escaner.ajudantesOk = false; return aqui(); } // um falhou: daqui em diante, tudo aqui
  const menores = [];
  for (const parte of partes) {
    menores.push(...parte.menores);
    if (melhor && parte.melhor) for (let i = 0; i < melhor.length; i++) if (parte.melhor[i] < melhor[i]) melhor[i] = parte.melhor[i];
  }
  return menores;
}

// Verso da carta (o lado azul com a Poké Ball), em pé e de cabeça para baixo: entra no banco como "verso"
// para os bolsos com a carta virada serem pulados, em vez de virarem um palpite errado.
const VERSOS = ['4ebd7483898c36d387e385b519513313', '6e8d7483c18cb6d387d3b5d531513b13', '6e8d7583c18c36d387d3a5d531513313',
  'ca2dd42385cc75f287c3b5f565252303', 'c22dd463a58d74f2c7e3acfb25252343', 'c22dd463a58d7cf087e3a4f7252523c3'];

// ---------- Aprendizado: o escâner aprende com as correções do Mestre ----------
// Cada correção guarda a impressão do desenho DA FOTO do Mestre (carta no plástico, com o brilho e a luz de
// casa) junto com a resposta: "+" é esta carta, "−" não é esta carta. As "+" entram no banco como mais uma
// impressão da carta (na próxima vez, a mesma carta na mesma situação bate quase igual); as "−" tiram a carta
// da lista quando a foto é parecida com a que o Mestre disse que não era. Fica neste aparelho
// (localStorage); o relatório (⚙) leva tudo para o Claude juntar em dados/aprendidas.txt, que vale para todos.
const CHAVE_APRENDIZADO = 'pokecolecao:aprendizado';
const APRENDIZADO_MAX = 600;
const NEGATIVA_RAIO = 10; // foto até esta distância de uma "não é esta" tira a carta da lista
function lerAprendizado() {
  try { const d = JSON.parse(localStorage.getItem(CHAVE_APRENDIZADO)); return Array.isArray(d?.itens) ? d.itens : []; } catch { return []; }
}
function ensinar(impressao, id, sinal, origem = '') {
  if (!impressao || !id || id === 'verso') return;
  const h = typeof impressao === 'string' ? lerAssinatura(impressao) : impressao;
  const hex = hexAssinatura(h);
  // tira o que repete (mesma carta, mesma foto) e o que contradiz (o Mestre mudou de ideia)
  const itens = lerAprendizado().filter((x) => !(x.id === id && distanciaArte(h, lerAssinatura(x.h)) <= (x.sinal === sinal ? 4 : NEGATIVA_RAIO)));
  itens.unshift({ h: hex, id, sinal, origem, quando: Date.now() });
  try { localStorage.setItem(CHAVE_APRENDIZADO, JSON.stringify({ versao: 1, itens: itens.slice(0, APRENDIZADO_MAX) })); } catch (e) { console.debug('[foto] aprendizado não salvou:', e); }
  console.debug('[foto] aprendi:', sinal > 0 ? 'é' : 'não é', id, hex);
  esquecerBanco();
}
// O banco muda (aprendeu algo): monta de novo na próxima leitura, e os ajudantes recebem o novo
function esquecerBanco() {
  assinaturasPromessa = null;
  const velhos = ajudantesPromessa;
  ajudantesPromessa = null;
  velhos?.then((a) => a?.forEach((x) => x.w.terminate())).catch(() => {});
}

// Banco de impressões (carregado só quando o Mestre usa o reconhecimento): o banco das imagens oficiais,
// as fotos aprendidas que vêm com o site (dados/aprendidas.txt) e as que o Mestre ensinou neste aparelho
let textoBancoPromessa = null;
let assinaturasPromessa = null;
function carregarAssinaturas() {
  textoBancoPromessa ??= Promise.all([
    fetch(`dados/assinaturas.txt?v=${VERSAO}`).then((r) => { if (!r.ok) throw new Error('banco de desenhos indisponível'); return r.text(); }),
    fetch(`dados/aprendidas.txt?v=${VERSAO}`).then((r) => (r.ok ? r.text() : '')).catch(() => ''),
  ]).catch((e) => { textoBancoPromessa = null; throw e; });
  return assinaturasPromessa ??= textoBancoPromessa.then(([base, aprendidas]) => {
    const linhas = [...base.split('\n'), ...VERSOS.map((h) => `verso ${h}`), ...aprendidas.split('\n').filter((l) => !l.startsWith('#')),
      ...lerAprendizado().map((x) => `${x.sinal < 0 ? '-' : ''}${x.id} ${x.h}`)].filter((l) => l.trim());
    const negativas = [];
    const positivas = linhas.filter((l) => {
      if (!l.startsWith('-')) return true;
      const [id, h] = l.slice(1).split(' ');
      negativas.push({ id, h: lerAssinatura(h) });
      return false;
    });
    const n = positivas.length;
    const ids = new Array(n), hashes = new Uint32Array(n * 4), cores = new Map(), indice = new Map();
    positivas.forEach((l, i) => {
      const [id, h, cor] = l.split(' ');
      ids[i] = id;
      for (let k = 0; k < 4; k++) hashes[i * 4 + k] = parseInt(h.slice(k * 8, k * 8 + 8), 16);
      if (cor) cores.set(id, cor); // energias básicas: cor média da arte
      if (!indice.has(id)) indice.set(id, i); // a 1ª impressão de cada carta (a oficial); as aprendidas vêm depois
    });
    const primeiro = new Uint32Array(n); // 1ª palavra de cada impressão, contígua: o filtro rápido lê só ela
    for (let i = 0; i < n; i++) primeiro[i] = hashes[i * 4];
    return { ids, hashes, primeiro, indice, cores, negativas };
  });
}

// Compara o desenho da carta (retângulo aproximado da carta na fonte, em pixels) com o banco.
// A carta nunca fica perfeitamente enquadrada (perspectiva, bolso do fichário), então testa vários
// recortes: uma busca grossa (deslocamentos e escalas) e depois uma fina em volta dos melhores.
// O recorte que mais se parece com alguma carta do banco é o alinhamento certo.
// Devolve as melhores [{ id, dist }] (dist de 0 a 128: quanto menor, mais parecido).
async function acharPorDesenho(fonteOriginal, carta, { amplo = false, procurarTamanho = false } = {}) {
  let fonte = fonteOriginal;
  const banco = await carregarAssinaturas();
  const n = banco.ids.length;
  const melhor = new Uint8Array(n).fill(99); // menor distância de cada carta (vetor: um Map aqui deixava tudo lento)
  // usa sempre um retângulo no formato exato de carta (63×88), centralizado no espaço dado
  if (carta.w / carta.h > 63 / 88) { const w = carta.h * 63 / 88; carta = { ...carta, x: carta.x + (carta.w - w) / 2, w }; }
  else { const h = carta.w * 88 / 63; carta = { ...carta, y: carta.y + (carta.h - h) / 2, h }; }
  // Reduz a área em volta da carta UMA vez (carta com ~240 px): recortar da foto grande a cada teste é lento
  const margem = procurarTamanho ? 0.65 : amplo ? 0.55 : 0.12;
  const ex = Math.max(0, carta.x - carta.w * margem), ey = Math.max(0, carta.y - carta.h * margem);
  const ew = Math.min(fonte.width, carta.x + carta.w * (1 + margem)) - ex, eh = Math.min(fonte.height, carta.y + carta.h * (1 + margem)) - ey;
  const k = Math.min(1, 240 / carta.w);
  const trabalho = document.createElement('canvas');
  trabalho.width = Math.max(1, Math.round(ew * k)); trabalho.height = Math.max(1, Math.round(eh * k));
  const ctxT = trabalho.getContext('2d', { willReadFrequently: true });
  ctxT.imageSmoothingQuality = 'high';
  ctxT.drawImage(fonte, ex, ey, ew, eh, 0, 0, trabalho.width, trabalho.height);
  const original = carta;
  carta = { x: (carta.x - ex) * k, y: (carta.y - ey) * k, w: carta.w * k, h: carta.h * k };
  fonte = trabalho;
  const W = fonte.width, H = fonte.height;
  const [ax, ay, aw, ah] = AREA_ARTE;
  let melhorAlinhamento = { d: 99 };
  // Testa uma leva de recortes de uma vez (divididos entre os ajudantes) e guarda a distância de cada um em t.d
  const testar = async (lista) => {
    const validos = [], janelas = [];
    for (const t of lista) {
      const cw = carta.w * t.e * t.p, ch = carta.h * t.e;
      const cx = carta.x + (carta.w - cw) / 2 + t.dx * carta.w, cy = carta.y + (carta.h - ch) / 2 + t.dy * carta.h;
      const sx = cx + ax * cw, sy = cy + ay * ch, sw = aw * cw, sh = ah * ch;
      t.d = 99;
      if (sx < -2 || sy < -2 || sx + sw > W + 2 || sy + sh > H + 2) continue;
      t.ret = { x: cx, y: cy, w: cw, h: ch };
      validos.push(t); janelas.push([sx, sy, sw, sh]);
    }
    const menores = await compararJanelas(fonte, janelas, banco, 11, melhor); // filtro rápido: 1ª palavra com até 11 bits diferentes
    validos.forEach((t, i) => {
      t.d = menores[i];
      if (t.d < melhorAlinhamento.d) melhorAlinhamento = { d: t.d, ...t.ret };
    });
  };
  // busca grossa
  const desl = procurarTamanho ? [-0.26, -0.22, -0.18, -0.14, -0.1, -0.06, -0.02, 0.02, 0.06, 0.1, 0.14, 0.18, 0.22, 0.26]
    : amplo ? [-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15] : [-0.04, 0, 0.04];
  const escalas = procurarTamanho ? [0.5, 0.6, 0.7, 0.8, 0.9, 1] : amplo ? [0.85, 0.95, 1.05, 1.18, 1.32] : [0.95, 1, 1.05];
  amplo ||= procurarTamanho;
  const tentativas = [];
  const proporcoes = amplo ? [1, 1.12] : [1]; // foto inclinada "achata" a altura: carta parece mais larga
  for (const p of proporcoes) for (const e of escalas) for (const dy of desl) for (const dx of desl) tentativas.push({ dx, dy, e, p });
  await testar(tentativas);
  // busca fina em volta dos 6 melhores recortes
  if (amplo) {
    tentativas.sort((a, b) => a.d - b.d);
    const finas = [];
    for (const t of tentativas.slice(0, 6)) {
      for (const de of [-0.04, 0, 0.04]) for (const fy of [-0.03, -0.015, 0, 0.015, 0.03]) for (const fx of [-0.03, -0.015, 0, 0.015, 0.03]) {
        if (fx || fy || de) finas.push({ dx: t.dx + fx, dy: t.dy + fy, e: t.e + de, p: t.p });
      }
    }
    await testar(finas);
    tentativas.push(...finas);
  }
  // Nos 3 melhores recortes, compara com o banco inteiro, sem o filtro rápido: com reflexo, holo ou carta dourada,
  // a 1ª palavra da impressão muda mais de 11 bits em até 1 de cada 5 fotos, e a carta certa nem entrava na
  // lista (a conferência fina não tinha como achá-la). São só 3 comparações completas: alguns milissegundos.
  // Recortes para a conferência fina: os melhores pelo desenho e os melhores do tamanho da carta inteira (com
  // reflexo forte, o "mais parecido com alguma carta" às vezes é um pedaço do meio da carta, no lugar errado)
  const comRet = tentativas.filter((t) => t.ret && t.d < 99).sort((a, b) => a.d - b.d);
  const maiorH = Math.max(0, ...comRet.map((t) => t.ret.h));
  const alinhamentos = [];
  const distinto = (q) => alinhamentos.every((o) => Math.abs(o.x + o.w / 2 - q.x - q.w / 2) > 0.03 * q.w || Math.abs(o.y + o.h / 2 - q.y - q.h / 2) > 0.03 * q.h || Math.abs(o.h - q.h) > 0.05 * q.h);
  for (const t of comRet) { if (alinhamentos.length >= 4) break; if (distinto(t.ret)) alinhamentos.push(t.ret); }
  for (const t of comRet.filter((t) => t.ret.h >= 0.8 * maiorH).slice(0, 12)) { if (alinhamentos.length >= 7) break; if (distinto(t.ret)) alinhamentos.push(t.ret); }
  // cada recorte também guarda as suas 6 mais parecidas (a carta certa pode estar só na lista do recorte certo)
  const doRecorte = new Uint8Array(n), listasDosRecortes = [];
  for (const { x, y, w, h } of alinhamentos) {
    doRecorte.fill(99);
    maisParecida(assinaturaArte(fonte, x + ax * w, y + ay * h, aw * w, ah * h), banco, 32, doRecorte);
    const top = [];
    for (let i = 0; i < n; i++) if (doRecorte[i] <= FINA_DIST_MAX) { if (doRecorte[i] < melhor[i]) melhor[i] = doRecorte[i]; top.push(i); }
    top.sort((a, b) => doRecorte[a] - doRecorte[b]);
    const vistos = new Set();
    for (const i of top) { const id = banco.ids[i]; if (id === 'verso' || vistos.has(id)) continue; vistos.add(id); if (vistos.size >= 6) break; }
    listasDosRecortes.push([...vistos]);
  }
  const candidatasDoRecorte = new Set(); // intercaladas: a 1ª de cada recorte, depois a 2ª…
  for (let k = 0; k < 6; k++) for (const l of listasDosRecortes) if (l[k]) candidatasDoRecorte.add(l[k]);
  // menor distância de cada CARTA (uma carta pode ter mais de uma impressão: a oficial e as fotos aprendidas)
  const porId = new Map();
  for (let i = 0; i < n; i++) if (melhor[i] < 46) { const id = banco.ids[i]; if (!(porId.get(id) <= melhor[i])) porId.set(id, melhor[i]); }
  const m = melhorAlinhamento;
  // impressão da foto no melhor alinhamento: é o que o Mestre ensina quando corrige
  const impressao = m.d < 99 ? assinaturaArte(fonte, m.x + ax * m.w, m.y + ay * m.h, aw * m.w, ah * m.h).slice() : null;
  // "não é esta": o Mestre já disse que uma foto assim não era esta carta
  if (impressao) for (const neg of banco.negativas) if (porId.has(neg.id) && distanciaArte(impressao, neg.h) <= NEGATIVA_RAIO) porId.delete(neg.id);
  const lista = [...porId].sort((a, b) => a[1] - b[1]).slice(0, 12).map(([id, dist]) => ({ id, dist })); // 10+ para a conferência fina
  lista.retangulo = m.d < 99 ? { d: m.d, x: ex + m.x / k, y: ey + m.y / k, w: m.w / k, h: m.h / k } : { d: 99, ...original }; // onde a carta está de verdade
  lista.distDe = (id) => porId.get(id); // de qualquer carta, não só das 8 primeiras
  lista.candidatasDosRecortes = [...candidatasDoRecorte];
  lista.alinhamentos = alinhamentos.map((q) => ({ x: ex + q.x / k, y: ey + q.y / k, w: q.w / k, h: q.h / k })); // em pixels da foto
  lista.impressao = impressao;
  return lista;
}

// Régua do desenho (calibrada com fotos reais de fichário): distância ≤ 22 e folga ≥ 5 para a 2ª = certeza
const DESENHO_CERTO = 22, DESENHO_FOLGA = 5, DESENHO_MAX = 31;
// Sem folga, o 1º do desenho até esta distância vira certeza se o nome lido (OCR) for o dele.
// Acima disso o OCR quase nunca ajuda (o número borrado ele não lê): na página, nem tenta (é o que demora).
const DESENHO_NOME = 28;

// Gêmeas: o MESMO desenho em mais de uma carta (reimpressão em outra coleção, como o Gastly de Fogo
// Fantasmagórico e o de Heróis Excelsos). O desenho não separa uma da outra, então elas contam juntas
// na folga; quem escolhe a versão é o número impresso ou as outras cartas (da foto e da coleção).
const GEMEAS_MAX = 6; // diferença máxima (bits) entre as impressões de duas cartas com o mesmo desenho
function gemeasDoTopo(visto, banco) {
  const topo = visto[0];
  if (!topo || topo.id === 'verso') return [];
  const i = banco.indice.get(topo.id) * 4, h = banco.hashes.subarray(i, i + 4);
  return visto.filter((v) => v.id !== 'verso' && (v.id === topo.id || distanciaArte(h, banco.hashes, banco.indice.get(v.id) * 4) <= GEMEAS_MAX)).map((v) => v.id);
}

// Identifica uma carta: compara o desenho; se ficar em dúvida, lê o número/nome (OCR) e junta as pistas.
// carta: retângulo aproximado da carta na fonte (pixels). lerTexto: função que devolve a leitura OCR (opcional).
// Devolve { certeza, notas } — notas no mesmo formato de acharCandidatas.
// visto: resultado de uma busca anterior do desenho (para não refazer a busca quando só falta ler o texto).
// Energias: o desenho em cinza é quase igual entre os tipos de uma série. Entre as parecidas pelo desenho,
// as de cor incompatível com a foto (outro tipo, sem dúvida) saem da lista; a ordem e as distâncias continuam
// as do desenho (a cor nunca dá certeza sozinha). Se na frente ficarem só energias de cor compatível, vale
// como palpite: amarelo, o Mestre escolhe.
function desempatarPelaCor(fonte, visto, banco) {
  const r = visto.retangulo, topo = visto[0];
  if (!topo || !r || r.d >= 99 || !banco.cores.has(topo.id)) return visto; // só quando a 1ª é uma energia básica
  const perto = visto.filter((v) => banco.cores.has(v.id) && v.dist <= topo.dist + DESENHO_FOLGA + 2);
  const [ax, ay, aw, ah] = AREA_ARTE;
  const daFoto = matiz(corDaArte(fonte, r.x + ax * r.w, r.y + ay * r.h, aw * r.w, ah * r.h));
  const fora = new Set(perto.filter((v) => corIncompativel(daFoto, matiz(banco.cores.get(v.id)))));
  const novo = visto.filter((v) => !fora.has(v));
  novo.retangulo = r;
  novo.distDe = visto.distDe;
  const frente = novo.filter((v) => novo[0] && v.dist - novo[0].dist < DESENHO_FOLGA);
  novo.energia = frente.length > 0 && frente.every((v) => banco.cores.has(v.id));
  // Quase empatadas no desenho (Fogo × Luta…): a de cor mais parecida vai para a frente, com a mesma
  // distância da 1ª — assim fica sem folga (palpite, nunca certeza), mas com a sugestão certa em 1º.
  if (novo.energia && frente.length > 1) {
    const longe = (v) => {
      const m = matiz(banco.cores.get(v.id));
      if (daFoto.s < 0.15) return m.s; // foto quase cinza: a menos colorida
      const dh = Math.abs(m.h - daFoto.h);
      return m.s < 0.15 ? 1 : Math.min(dh, 360 - dh) / 180;
    };
    const melhor = frente.reduce((a, b) => (longe(b) < longe(a) ? b : a));
    if (melhor !== novo[0]) {
      novo.splice(novo.indexOf(melhor), 1);
      novo.unshift({ ...melhor, dist: novo[0].dist });
    }
  }
  return novo;
}

// conferir: mesmo com o desenho certo, lê o nome (certeza apertada: o nome pode apontar outra carta parecida)
async function identificar(fonte, carta, { lerTexto = null, procurarTamanho = false, visto = null, conferir = false } = {}) {
  visto ??= desempatarPelaCor(fonte, await acharPorDesenho(fonte, carta, { amplo: true, procurarTamanho }), await carregarAssinaturas());
  const base = { retangulo: visto.retangulo, visto };
  if (visto[0]?.id === 'verso') return { ...base, certeza: false, notas: [], verso: true }; // carta virada
  // folga contada contra a 1ª carta de desenho DIFERENTE (as gêmeas empatam sempre)
  const gemeas = gemeasDoTopo(visto, await carregarAssinaturas());
  const outra = visto.find((v) => v.id !== 'verso' && !gemeas.includes(v.id));
  const grupoCerto = !!visto[0] && visto[0].dist <= DESENHO_CERTO && (outra?.dist ?? 99) - visto[0].dist >= DESENHO_FOLGA;
  const extra = { ...(gemeas.length > 1 ? { gemeas, grupoCerto } : {}), ...(visto.energia ? { energia: true } : {}) };
  const porId = new Map();
  // nome/número/imagem só das 4 primeiras, todas juntas (vêm do catálogo próprio; sem ele, da internet)
  const parecidas = visto.filter((x) => x.dist <= DESENHO_MAX && x.id !== 'verso').slice(0, 4);
  const cartas = await Promise.all(parecidas.map((v) => cartaPorId(v.id)));
  parecidas.forEach((v, i) => {
    const c = cartas[i];
    if (c) porId.set(v.id, { carta: c, set: estado.infoSets.get(setDaCarta(v.id)), nome: 0, bateNumero: false, bateTotal: false, dist: v.dist, nota: 0.7 * (40 - v.dist) / 40 });
  });
  const ordenar = () => [...porId.values()].sort((a, b) => b.nota - a.nota || (a.dist ?? 99) - (b.dist ?? 99));
  const certoPeloDesenho = grupoCerto && gemeas.length === 1 && porId.has(visto[0].id);
  if (certoPeloDesenho && !(conferir && lerTexto)) return { ...base, certeza: true, notas: ordenar() };
  if (!lerTexto) return { ...base, ...extra, certeza: false, notas: ordenar().slice(0, 6) };
  // Dúvida: o número impresso separa, por exemplo, reimpressões com o mesmo desenho
  const leitura = await lerTexto();
  const notasTexto = leitura ? await acharCandidatas(leitura) : [];
  for (const n of notasTexto) {
    const ja = porId.get(n.carta.id);
    if (ja) { ja.nota += n.nota; ja.nome = n.nome; ja.bateNumero = n.bateNumero; ja.bateTotal = n.bateTotal; continue; }
    // achada pelo nome: o desenho também a viu (mesmo fora das 8 primeiras)? então ganha a distância dela
    const d = visto.distDe?.(n.carta.id);
    porId.set(n.carta.id, d != null && d <= DESENHO_MAX ? { ...n, dist: d, nota: n.nota + 0.7 * (40 - d) / 40 } : { ...n });
  }
  // As cartas que o desenho achou também são comparadas com o nome lido (a busca por nome do TCGdex
  // não acha "telepatica" sem o acento, nem nomes em inglês no catálogo em português)
  if (leitura) {
    const p = palavrasDaLeitura(leitura);
    for (const n of porId.values()) {
      if (n.nome) continue;
      n.nome = nomeNaLeitura(n.carta.name, p);
      n.nota += n.nome * 0.5;
    }
  }
  // O nome lido aponta uma carta que o desenho também acha parecida (até DESENHO_NOME), e nenhuma outra com esse
  // nome chega perto no desenho: as duas pistas juntas dão certeza — mesmo sem folga no desenho (foto inclinada,
  // reflexo) e mesmo que o 1º do desenho seja outra carta (ex.: Cyclone Energy × Energia Telepática, redemoinhos
  // parecidos em cinza). O número pequeno e borrado o OCR quase nunca lê; o nome, grande, ele lê bem.
  const peloNome = [...porId.values()].filter((n) => n.nome >= 0.7 && n.dist != null && n.dist <= DESENHO_NOME).sort((a, b) => a.dist - b.dist);
  const doNome = peloNome[0];
  const nomeConfirma = !!doNome && doNome.dist <= (visto[0]?.dist ?? 0) + 8
    && peloNome.slice(1).every((n) => n.dist - doNome.dist >= DESENHO_FOLGA || gemeas.includes(n.carta.id));
  if (nomeConfirma) doNome.nota += 1; // vai para a frente
  const grupoDoNome = nomeConfirma && gemeas.length > 1 && gemeas.includes(doNome.carta.id);
  if (grupoDoNome) extra.grupoCerto = true; // gêmeas: a versão sai pelo número ou pela coleção
  const notas = ordenar();
  const topo = notas[0];
  const certeza = !!topo && (
    (topo.dist <= 28 && topo.bateNumero && topo.bateTotal) // desenho parecido + número e total batem
    || (nomeConfirma && !grupoDoNome && topo === doNome)
    || (!nomeConfirma && certoPeloDesenho && topo.carta.id === visto[0].id) // conferido: o nome não apontou outra
    || (temCerteza(notasTexto) && notasTexto[0].carta.id === topo.carta.id));
  return { ...base, ...extra, certeza, notas: notas.slice(0, 6) };
}

// Catálogo próprio (dados/cartas.txt: id, número, nome e imagem de todas as cartas físicas, em português).
// O reconhecimento dá nome às cartas por ele, sem baixar coleção nenhuma da API (cada coleção era um pedido
// à internet, e era o que mais demorava).
let catalogoLocalPromessa = null;
function carregarCatalogoLocal() {
  return catalogoLocalPromessa ??= fetch(`dados/cartas.txt?v=${VERSAO}`).then((r) => {
    if (!r.ok) throw new Error('catálogo próprio indisponível');
    return r.text();
  }).then((t) => {
    const mapa = new Map();
    for (const l of t.split('\n')) {
      if (!l) continue;
      const [id, localId, name, imagem] = l.split('\t');
      mapa.set(id, imagem ? { id, localId, name, image: `${ASSETS}/${imagem}` } : { id, localId, name });
    }
    return mapa;
  }).catch((e) => { catalogoLocalPromessa = null; throw e; });
}

// Carta (nome, número, imagem) a partir do id: catálogo próprio; se não tiver, pela API
async function cartaPorId(id) {
  if (cartasConhecidas.has(id)) return cartasConhecidas.get(id);
  if (estado.config.idioma === 'pt') {
    const local = (await carregarCatalogoLocal().catch(() => null))?.get(id);
    if (local) { cartasConhecidas.set(id, local); return local; }
  }
  const set = await carregarSet(setDaCarta(id)).catch(() => null);
  const c = set?.cards?.find((x) => x.id === id);
  if (c) cartasConhecidas.set(id, c);
  return c ?? null;
}

// Coleções físicas por total impresso (mais novas primeiro)
function setsPorTotal() {
  const porTotal = new Map();
  for (const s of estado.infoSets.values()) {
    const t = s.cardCount?.official;
    if (s.digital || !t) continue; // TCG Pocket não tem carta de papel
    if (!porTotal.has(t)) porTotal.set(t, []);
    porTotal.get(t).push(s.id);
  }
  return porTotal;
}

// Junta candidatas pelo número impresso e pelo nome, e dá uma nota para cada
// Palavras lidas pelo OCR: do topo da carta (onde fica o nome) e de tudo
function palavrasDaLeitura(leitura) {
  const topo = normalizar(leitura.textoTopo).split(' ').filter(Boolean);
  const tudo = normalizar(leitura.textoTopo + ' ' + leitura.textoInteiro).split(' ').filter(Boolean);
  return { topo, tudo, juntoTopo: topo.join(''), juntoTudo: tudo.join('') };
}
// Quão bem o nome de uma carta aparece no que o OCR leu (0 a 1)
function nomeNaLeitura(nome, p) {
  return Math.max(semelhancaNome(nome, p.topo), semelhancaNome(nome, p.tudo) * 0.9,
    semelhancaPalavras(nome, p.topo), semelhancaPalavras(nome, p.tudo) * 0.9,
    semelhancaDentro(nome, p.juntoTopo), semelhancaDentro(nome, p.juntoTudo) * 0.9);
}

async function acharCandidatas(leitura) {
  const porTotal = setsPorTotal();
  const { topo: palavrasTopo, tudo: palavrasTudo } = palavrasDaLeitura(leitura);
  const candidatas = new Map();
  const add = (c) => { if (c?.id && !candidatas.has(c.id) && !estado.infoSets.get(setDaCarta(c.id))?.digital) candidatas.set(c.id, c); };

  // 1) Pelo número: coleções com esse total impresso, carta com esse número
  for (const { numero: lido, total } of leitura.numeros.slice(0, 3)) {
    for (const setId of (porTotal.get(total) ?? []).slice(0, 15)) {
      const set = await carregarSet(setId).catch(() => null);
      add(set?.cards?.find((c) => normalizarNumero(c.localId) === lido));
    }
  }
  // 2) Pelo nome: as palavras mais longas do topo da carta
  const termos = [...new Set(palavrasTopo.filter((p) => p.length >= 4 && !/\d/.test(p) && !PALAVRAS_IGNORADAS.has(p)))]
    .sort((a, b) => b.length - a.length).slice(0, 2);
  for (const termo of termos) {
    const res = await api(`/cards?name=${encodeURIComponent(termo)}`).catch(() => []);
    if (Array.isArray(res)) res.slice(0, 400).forEach(add);
  }

  const notas = [...candidatas.values()].map((c) => {
    const set = estado.infoSets.get(setDaCarta(c.id));
    const nome = Math.max(semelhancaNome(c.name, palavrasTopo), semelhancaNome(c.name, palavrasTudo) * 0.9,
      semelhancaPalavras(c.name, palavrasTopo), semelhancaPalavras(c.name, palavrasTudo) * 0.9);
    const num = leitura.numeros.find((n) => n.numero === normalizarNumero(c.localId));
    const bateNumero = !!num;
    const bateTotal = !!num && set?.cardCount?.official === num.total;
    return { carta: c, set, nome, bateNumero, bateTotal };
  });
  const calcularNota = (n) => { n.nota = n.nome * 0.5 + (n.bateNumero ? 0.3 : 0) + (n.bateTotal ? 0.2 : 0); };
  notas.forEach(calcularNota);
  // Em caso de empate, coleções mais novas primeiro
  const ordem = (n) => estado.ordemSet.get(setDaCarta(n.carta.id)) ?? 1e9;
  const ordenar = () => notas.sort((a, b) => b.nota - a.nota || ordem(a) - ordem(b));
  ordenar();
  // Segunda olhada, só nas melhores: o nome pode estar grudado em outras letras
  const juntoTopo = palavrasTopo.join(''), juntoTudo = palavrasTudo.join('');
  for (const n of notas.slice(0, 12)) {
    const dentro = Math.max(semelhancaDentro(n.carta.name, juntoTopo), semelhancaDentro(n.carta.name, juntoTudo) * 0.9);
    if (dentro > n.nome) { n.nome = dentro; calcularNota(n); }
  }
  ordenar();
  return notas.filter((n) => n.nota >= 0.35).slice(0, 8);
}

function temCerteza(notas) {
  const [a, b] = notas;
  if (!a) return false;
  const folga = !b || a.nota - b.nota >= 0.15;
  return folga && a.nome >= 0.6 && ((a.bateNumero && a.bateTotal) || (a.bateNumero && a.nome >= 0.85));
}

function descreverCarta(n) {
  return `${n.carta.name} · #${n.carta.localId}${n.set ? ` · ${n.set.name}` : ''}`;
}

// Reconhecer não conta repetidas: só marca se o Mestre ainda não tem a carta.
// Devolve true se marcou agora, false se já tinha. (Quantidade dá para mudar no "i" da carta.)
function marcarSeNova(carta) {
  estado.config.fotosReconhecidas = (estado.config.fotosReconhecidas || 0) + 1;
  salvarConfig();
  if (qtdDe(carta.id) > 0) return false;
  definirQtd(carta.id, 1, carta);
  return true;
}

// A maior carta (63×88) que cabe na imagem, centralizada: ponto de partida para uma carta solta
function cartaGrandeNaFoto(fonte) {
  const h = Math.min(fonte.height, fonte.width * 88 / 63), w = h * 63 / 88;
  return { x: (fonte.width - w) / 2, y: (fonte.height - h) / 2, w, h };
}

const PALPITE_MAX = 22; // acima disso o desenho é parecido demais com várias cartas: não vale como palpite
// Palpite que vale mostrar: desenho parecido E com uma opção na frente das outras
// (palpite "inventado" costuma ter várias cartas quase empatadas)
function palpiteBom(r) {
  const a = r.notas[0];
  if (!a || r.corErrada) return false;
  if (r.finaPalpite) return true; // a conferência fina achou parecida (outra versão perto, ou sem folga): o Mestre confirma
  if (r.corFraca && (a.dist ?? 99) <= PALPITE_MAX) return true; // desenho certo, cor em dúvida: o Mestre confirma
  if (a.bateNumero && a.bateTotal && (a.dist ?? 99) <= 28) return true; // o número impresso confirma
  if (r.energia && (a.dist ?? 99) <= PALPITE_MAX) return true; // energias do mesmo tipo na frente: o Mestre escolhe a versão
  const b = r.notas.find((n) => n !== a && !r.gemeas?.includes(n.carta.id)); // gêmeas não contam como rival
  return (a.dist ?? 99) <= PALPITE_MAX && (b?.dist ?? 99) - a.dist >= 4;
}

// ---------- Conferência pela cor (imagem oficial) ----------
// O desenho é comparado em cinza, e com 20 mil cartas sempre aparece uma "parecida por acaso" quando a foto tem
// reflexo do plástico (Ralts no lugar do Illumise, Zorua no lugar do Spritzee). Antes de marcar, as cores do
// desenho da foto são comparadas com as da imagem oficial da carta (12×8 pontos, só a cor, sem o brilho): a
// carta certa repete o desenho das cores (correlação ~0,6 a 0,9), a parecida por acaso não (~−0,3 a 0,2).
// Vale também para as energias: o símbolo num fundo liso "parece" um pedaço de qualquer carta.
// Sem internet ou carta sem imagem: não confere (fica como estava).
const COR_ERRADA = 0.25, COR_FRACA = 0.45;
const amostrasOficiais = new Map(); // id → Promise<amostra | null>
function amostraDeCor(fonte, r) {
  const [ax, ay, aw, ah] = AREA_ARTE;
  const ctx = canvasReusado(amostraDeCor, 12, 8);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fonte, r.x + ax * r.w, r.y + ay * r.h, aw * r.w, ah * r.h, 0, 0, 12, 8);
  const d = ctx.getImageData(0, 0, 12, 8).data, rg = new Float32Array(96), yb = new Float32Array(96);
  for (let i = 0; i < 96; i++) { const R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2]; rg[i] = R - G; yb[i] = (R + G) / 2 - B; }
  return { rg, yb };
}
function amostraOficial(carta) {
  if (!amostrasOficiais.has(carta.id)) amostrasOficiais.set(carta.id, (async () => {
    const url = urlImagem(carta, 'low');
    if (!url) return null;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    const ok = await Promise.race([img.decode().then(() => true, () => false), new Promise((r) => setTimeout(() => r(false), 3000))]);
    return ok ? amostraDeCor(img, { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }) : null;
  })().catch(() => null).then((a) => { if (!a) amostrasOficiais.delete(carta.id); return a; })); // falhou: tenta de novo outra hora
  return amostrasOficiais.get(carta.id);
}
// correlação de cada canal de cor (−1 a 1) e quanto a cor varia (cinza ≈ 0: aí a correlação não diz nada)
function correlacao(a, b) {
  const n = a.length; let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let s = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; s += x * y; sa += x * x; sb += y * y; }
  return { c: s / Math.sqrt(sa * sb + 1e-9), da: Math.sqrt(sa / n), db: Math.sqrt(sb / n) };
}
// 'ok', 'fraca' (vira palpite) ou 'errada' (não é esta carta); null = não deu para conferir
async function conferirCor(fonte, res) {
  const r = res.retangulo, topo = res.notas?.[0];
  if (!topo || !r || r.d >= 99 || (topo.nome ?? 0) >= 0.85) return null; // nome lido batendo: já conferida
  const oficial = await amostraOficial(topo.carta);
  if (!oficial) return null;
  const foto = amostraDeCor(fonte, r);
  const a = correlacao(foto.rg, oficial.rg), b = correlacao(foto.yb, oficial.yb);
  if (Math.max(a.da, b.da) < 6 || Math.max(a.db, b.db) < 6) return null; // foto ou carta quase sem cor
  const m = (a.c + b.c) / 2;
  console.debug('[foto] cor', topo.carta.id, m.toFixed(2));
  return m < COR_ERRADA ? 'errada' : m < COR_FRACA ? 'fraca' : 'ok';
}
// Aplica a conferência: cor errada = não reconheci; cor fraca = palpite (o Mestre confirma)
async function conferirPelaCor(fonte, res) {
  if (!res?.notas?.length || res.verso) return res;
  const cor = await conferirCor(fonte, res).catch(() => null);
  if (cor === 'errada') return { ...res, certeza: false, corErrada: true };
  if (cor === 'fraca' && res.certeza) return { ...res, certeza: false, corFraca: true };
  return res;
}

// ---------- Conferência fina (imagem oficial, ponto a ponto) ----------
// O desenho (impressão de 128 bits) acha a carta certa entre as 10 primeiras quase sempre, mas com plástico,
// reflexo, holo ou carta dourada a distância passa da régua e ele não tem coragem de marcar. Aqui o desenho da
// foto é comparado com o desenho oficial de cada candidata em 32×24 pontos:
// - reflexo (ponto claro e sem cor na foto) e os vizinhos dele não contam;
// - a luz de fundo (névoa do plástico, faixa de brilho) sai: cada ponto vira "mais claro/escuro que a volta";
// - o recorte pode deslizar ±2 pontos (o retângulo achado nunca é exato);
// - luz (contraste) e cor são medidas separadas. A carta dourada não tem a cor da imagem oficial: vale só a luz.
// Calibrado com 2.142 fotos simuladas (357 cartas × plástico, holo, dourada, reflexos pela carta, página de
// longe; carta torta, luz amarela, ruído, JPEG): a certa dá 0,8–0,98; as outras, abaixo de ~0,4.
// Sem internet (imagens oficiais não carregam): fica a conferência pela cor de antes.
const FINA_NOTA = 0.65, FINA_LUZ = 0.6, FINA_FOLGA = 0.2; // certeza: nota (luz+cor) OU só a luz, com folga
// "só a luz" (carta dourada: a cor some) não vale com a cor CONTRÁRIA: dourada dá cor −0,1 a 0,3; carta
// parecida por acaso com a luz batendo deu cor −0,37 (e com 30 candidatas sempre aparece uma)
const FINA_LUZ_COR_MIN = -0.1;
const FINA_PALPITE = 0.45, FINA_ERRADA = 0.3;              // palpite amarelo / nenhuma candidata parece
const FINA_MESMO_NOME = 0.1;  // outra versão do mesmo Pokémon tão perto assim: o Mestre escolhe (amarelo)
const FINA_CANDIDATAS = 10, FINA_DIST_MAX = 42;
// no máximo tantas imagens oficiais por carta (cada uma ~20 KB na 1ª vez): carta solta / cada bolso da página
const FINA_MAX_SOLTA = 18, FINA_MAX_PAGINA = 12;
const FW = 32, FH = 24, FM = 2; // pontos da amostra; FM = quanto o recorte da foto pode deslizar
// Índices de cada deslize (calculados uma vez): ponto da foto (com margem FM) × ponto da oficial
const DESLIZES = (() => {
  const cw = FW + 2 * FM, out = [];
  for (let dy = -FM; dy <= FM; dy++) for (let dx = -FM; dx <= FM; dx++) {
    const a = new Int32Array(FW * FH);
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) a[j * FW + i] = (j + FM + dy) * cw + (i + FM + dx);
    out.push(a);
  }
  return out;
})();
function amostraFina(fonte, x, y, w, h, m = 0) {
  const cw = FW + 2 * m, ch = FH + 2 * m, px = w / FW, py = h / FH;
  const ctx = canvasReusado(amostraFina, cw, ch);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, cw, ch);
  ctx.drawImage(fonte, x - m * px, y - m * py, w + 2 * m * px, h + 2 * m * py, 0, 0, cw, ch);
  const d = ctx.getImageData(0, 0, cw, ch).data, n = cw * ch;
  const L = new Float32Array(n), rg = new Float32Array(n), yb = new Float32Array(n), reflexo = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    L[i] = 0.299 * r + 0.587 * g + 0.114 * b; rg[i] = r - g; yb[i] = (r + g) / 2 - b;
    reflexo[i] = mx > 215 && mx - mn < 0.2 * mx ? 1 : 0;
  }
  // contraste local: tira a média 7×7 em volta (a névoa e a faixa de brilho do plástico mudam devagar)
  const Lh = new Float32Array(n);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    let s = 0, k = 0;
    for (let dy = -3; dy <= 3; dy++) { const yy = j + dy; if (yy < 0 || yy >= ch) continue; for (let dx = -3; dx <= 3; dx++) { const xx = i + dx; if (xx < 0 || xx >= cw) continue; s += L[yy * cw + xx]; k++; } }
    Lh[j * cw + i] = L[j * cw + i] - s / k;
  }
  const peso = new Uint8Array(n).fill(1); // reflexo e os vizinhos dele não contam
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) if (reflexo[j * cw + i]) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = i + dx, yy = j + dy; if (xx >= 0 && yy >= 0 && xx < cw && yy < ch) peso[yy * cw + xx] = 0; }
  }
  return { L: Lh, rg, yb, peso };
}
// correlação (−1 a 1) só nos pontos com peso; ia: índices na foto (a oficial vai de 0 a FW×FH)
function correlacaoFina(a, b, ia, peso) {
  let sa = 0, sb = 0, n = 0;
  for (let t = 0; t < ia.length; t++) if (peso[ia[t]]) { sa += a[ia[t]]; sb += b[t]; n++; }
  if (n < 60) return 0; // reflexo cobrindo quase tudo: não dá para dizer
  sa /= n; sb /= n;
  let s = 0, xa = 0, xb = 0;
  for (let t = 0; t < ia.length; t++) if (peso[ia[t]]) { const x = a[ia[t]] - sa, y = b[t] - sb; s += x * y; xa += x * x; xb += y * y; }
  return s / Math.sqrt(xa * xb + 1e-9);
}
const SEM_DESLIZE = DESLIZES[(DESLIZES.length - 1) / 2];
// rapida: só sem deslizar (para escolher o recorte antes de testar os 25 deslizes)
function semelhancaFina(foto, oficial, rapida = false) {
  let melhor = -2, ia = SEM_DESLIZE;
  for (const d of rapida ? [SEM_DESLIZE] : DESLIZES) { const c = correlacaoFina(foto.L, oficial.L, d, foto.peso); if (c > melhor) { melhor = c; ia = d; } }
  const cor = (correlacaoFina(foto.rg, oficial.rg, ia, foto.peso) + correlacaoFina(foto.yb, oficial.yb, ia, foto.peso)) / 2;
  return { luz: melhor, cor, s: 0.65 * melhor + 0.35 * cor };
}
const amostrasFinas = new Map(); // id → Promise<amostra | null> (as imagens também ficam no cache do navegador)
let falhasTcgdex = 0;
function amostraFinaOficial(carta) {
  if (!amostrasFinas.has(carta.id)) {
    if (amostrasFinas.size > 600) amostrasFinas.delete(amostrasFinas.keys().next().value);
    amostrasFinas.set(carta.id, (async () => {
      await carregarReserva();
      const abrir = async (url, ms) => {
        if (!url) return null;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = url;
        const ok = await Promise.race([img.decode().then(() => true, () => false), new Promise((r) => setTimeout(() => r(false), ms))]);
        return ok ? img : null;
      };
      // TCGdex primeiro; se ele falhou várias vezes seguidas (fora do ar), a reserva vai na frente
      const tcgdex = urlImagem(carta, 'low'), reserva = urlReserva(carta, 'low');
      const ordem = falhasTcgdex >= 3 ? [reserva, tcgdex] : [tcgdex, reserva];
      let img = await abrir(ordem[0], 4000);
      if (ordem[0] === tcgdex && tcgdex) falhasTcgdex = img ? 0 : falhasTcgdex + 1;
      img ??= await abrir(ordem[1], 4000);
      if (!img) return null;
      const [ax, ay, aw, ah] = AREA_ARTE, W = img.naturalWidth, H = img.naturalHeight;
      return amostraFina(img, ax * W, ay * H, aw * W, ah * H);
    })().catch(() => null).then((a) => { if (!a) amostrasFinas.delete(carta.id); return a; })); // falhou: tenta de novo outra hora
  }
  return amostrasFinas.get(carta.id);
}
// Nome sem acento, sem "ex", "V"…: duas cartas com o mesmo nome assim são versões do mesmo Pokémon
const nomeBase = (s) => (s ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
  .filter((w) => w && !['ex', 'v', 'vmax', 'vstar', 'gx', 'de', 'alola', 'galar', 'hisui', 'paldea'].includes(w)).join(' ');
// Ordem pela nota (ou pela luz) e se a 1ª vence com folga contra a 1ª carta de desenho diferente
// (outra versão do mesmo Pokémon não é rival aqui: quem decide entre as versões é FINA_MESMO_NOME)
function vencedoraFina(lista, campo, minimo, gemea, aceita = () => true) {
  const o = [...lista].sort((a, b) => b[campo] - a[campo]), a = o[0];
  if (!a || a[campo] < minimo || !aceita(a)) return null;
  const rival = o.find((y) => y !== a && !gemea(a, y) && nomeBase(y.carta.name) !== nomeBase(a.carta.name) && a[campo] - y[campo] > 0.03);
  return a[campo] - (rival?.[campo] ?? 0) >= FINA_FOLGA ? { a, campo, o } : null;
}
// O nome lido (OCR) ou o número impresso já confirmaram a carta: a conferência fina não desfaz
const confirmadaPeloTexto = (res) => { const t = res.notas?.[0]; return !!t && res.certeza && ((t.nome ?? 0) >= 0.85 || (t.bateNumero && t.bateTotal)); };
const finasFeitas = new WeakMap(); // visto → { r, ids, lista }: a mesma carta não é conferida duas vezes
async function conferirFino(fonte, res, { maximo = FINA_MAX_SOLTA } = {}) {
  if (!res || res.verso) return res;
  const v = res.visto, r = res.retangulo ?? v?.retangulo;
  if (!v?.length || !r || r.d >= 99) return conferirPelaCor(fonte, res);
  const feita = finasFeitas.get(v);
  if (feita && feita.r === r && (res.notas ?? []).every((n) => feita.ids.includes(n.carta.id))) return decidirFino(res, feita.lista, await carregarAssinaturas());
  const banco = await carregarAssinaturas();
  const ids = v.filter((x) => x.id !== 'verso' && x.dist <= FINA_DIST_MAX).slice(0, FINA_CANDIDATAS).map((x) => x.id);
  for (const id of v.candidatasDosRecortes ?? []) if (!ids.includes(id) && ids.length < maximo) ids.push(id); // as melhores de cada recorte
  for (const n of res.notas ?? []) if (!ids.includes(n.carta.id)) ids.push(n.carta.id); // achadas pelo nome lido
  if (!ids.length) return res;
  const cartas = await Promise.all(ids.map((id) => res.notas?.find((n) => n.carta.id === id)?.carta ?? cartaPorId(id).catch(() => null)));
  const oficiais = await Promise.all(cartas.map((c) => (c ? amostraFinaOficial(c) : null)));
  const [ax, ay, aw, ah] = AREA_ARTE;
  // o retângulo achado e os outros recortes candidatos (com reflexo forte, o achado pode estar no lugar errado)
  const recortes = [r, ...(v.alinhamentos ?? [])].slice(0, 8);
  const fotos = recortes.map((q) => amostraFina(fonte, q.x + ax * q.w, q.y + ay * q.h, aw * q.w, ah * q.h, FM));
  const lista = [];
  ids.forEach((id, i) => {
    if (!oficiais[i]) return;
    // melhor recorte sem deslizar; nele (e no retângulo achado), com os deslizes
    let rapida = null, qual = 0;
    fotos.forEach((f, k) => { const x = semelhancaFina(f, oficiais[i], true); if (!rapida || x.s > rapida.s) { rapida = x; qual = k; } });
    let melhor = null;
    for (const f of new Set([fotos[qual], fotos[0]])) { const x = semelhancaFina(f, oficiais[i]); if (!melhor || x.s > melhor.s) melhor = x; }
    lista.push({ id, carta: cartas[i], dist: v.distDe?.(id) ?? v.find((x) => x.id === id)?.dist ?? null, ...melhor });
  });
  // sem as imagens (sem internet) ou sem a 1ª do desenho: não dá para julgar; fica a conferência de antes
  conferirFino.ultima = lista; // para depurar (console)
  const primeira = v.find((x) => x.id !== 'verso')?.id;
  if (lista.length < Math.min(3, ids.length) || !lista.some((x) => x.id === primeira)) return conferirPelaCor(fonte, res);
  finasFeitas.set(v, { r, ids, lista });
  return decidirFino(res, lista, banco);
}
// Decide com as notas da conferência fina: certeza, palpite amarelo ou "não é nenhuma destas"
function decidirFino(res, lista, banco) {
  const v = res.visto;
  const hashDe = (id) => { const i = banco.indice.get(id); return i == null ? null : banco.hashes.subarray(i * 4, i * 4 + 4); };
  const gemea = (a, b) => { const ha = hashDe(a.id), hb = hashDe(b.id); return a.id === b.id || (!!ha && !!hb && distanciaArte(ha, hb) <= GEMEAS_MAX); };
  const energia = (x) => banco.cores.has(x.id); // energias básicas: só a cor separa os tipos, nunca só a luz
  const venceu = vencedoraFina(lista, 's', FINA_NOTA, gemea)
    ?? (energia([...lista].sort((a, b) => b.luz - a.luz)[0]) ? null : vencedoraFina(lista, 'luz', FINA_LUZ, gemea, (a) => a.cor >= FINA_LUZ_COR_MIN));
  const fina = [...lista].sort((a, b) => b.s - a.s).slice(0, 4).map((x) => ({ id: x.id, s: +x.s.toFixed(2), luz: +x.luz.toFixed(2), cor: +x.cor.toFixed(2) }));
  console.debug('[foto] fina', fina.map((x) => `${x.id} ${x.s}/${x.luz}`).join(' · '));
  // monta as notas na ordem da conferência, aproveitando o que o nome lido já tinha dado
  const notaDe = (x, valor) => {
    const ja = res.notas?.find((n) => n.carta.id === x.id);
    return { ...(ja ?? { nome: 0, bateNumero: false, bateTotal: false }), carta: x.carta, set: estado.infoSets.get(setDaCarta(x.id)), dist: x.dist, nota: valor, fina: +valor.toFixed(2) };
  };
  if (venceu) {
    const { a, campo, o } = venceu;
    // a carta do texto (nome/número) é a mesma (ou gêmea): mantém como estava
    if (confirmadaPeloTexto(res) && gemea(a, { id: res.notas[0].carta.id })) return { ...res, fina };
    if (confirmadaPeloTexto(res)) return { ...res, fina }; // texto e desenho discordam: o texto lido ganha
    const gemeas = o.filter((y) => gemea(a, y)).map((y) => y.id);
    // outra versão do mesmo Pokémon (reimpressão com desenho quase igual) perto demais: o Mestre escolhe
    const versoes = o.filter((y) => !gemea(a, y) && nomeBase(y.carta.name) === nomeBase(a.carta.name) && a[campo] - y[campo] <= FINA_MESMO_NOME);
    const frente = [a, ...o.filter((y) => y !== a && gemeas.includes(y.id)), ...versoes];
    const notas = [...frente, ...o.filter((y) => !frente.includes(y))].map((y) => notaDe(y, y[campo]));
    const novo = { ...res, notas: notas.slice(0, 6), fina, finaOk: true, corErrada: false, corFraca: false };
    if (versoes.length) return { ...novo, certeza: false, finaPalpite: true, gemeas: undefined, grupoCerto: false };
    if (gemeas.length > 1) return escolherGemea({ ...novo, certeza: false, gemeas, grupoCerto: true }, pontosDasColecoes());
    return { ...novo, certeza: true, gemeas: undefined, grupoCerto: false };
  }
  if (confirmadaPeloTexto(res)) return { ...res, fina };
  const o = [...lista].sort((a, b) => b.s - a.s), a = o[0];
  // o desenho já tinha certeza e a conferência fina concorda (mesma carta em 1º, nota boa): fica certa
  const topoDesenho = res.notas?.[0]?.carta.id;
  if (res.certeza && topoDesenho && gemea(a, { id: topoDesenho }) && Math.max(a.s, a.luz) >= FINA_PALPITE) return { ...res, fina };
  const notas = o.map((y) => notaDe(y, y.s)).slice(0, 6);
  // nenhuma candidata se parece com a foto (nem na luz): não reconhece (vai para 📋), em vez de marcar errado
  if (a.s < FINA_ERRADA && Math.max(...lista.map((y) => y.luz)) < FINA_ERRADA) return { ...res, notas, fina, certeza: false, corErrada: true, grupoCerto: false };
  // parecida, mas sem folga ou sem nota para certeza: palpite amarelo, com a mais parecida em 1º
  if (a.s >= FINA_PALPITE || (a.luz >= FINA_LUZ && a.cor >= FINA_LUZ_COR_MIN)) return { ...res, notas, fina, certeza: false, finaPalpite: true, grupoCerto: res.gemeas ? res.grupoCerto && gemea(a, { id: v[0].id }) : false };
  return { ...res, notas, fina, certeza: false, corFraca: !!res.certeza, grupoCerto: false };
}

// Pontos de cada coleção para escolher entre gêmeas: cartas certas da mesma foto (3 cada) e cartas
// que o Mestre já tem (1 cada)
function pontosDasColecoes(idsNaFoto = []) {
  const pontos = new Map();
  const somar = (s, n) => pontos.set(s, (pontos.get(s) ?? 0) + n);
  for (const id of idsNaFoto) somar(setDaCarta(id), 3);
  for (const [id, c] of Object.entries(estado.colecao.cartas)) somar(c.set ?? setDaCarta(id), 1);
  return pontos;
}
// Gêmeas: põe na frente a versão da coleção com mais pontos. Só dá certeza (marca sozinho) se o desenho
// for certo, a escolhida tiver 3+ pontos e as outras nenhum; senão fica para o Mestre confirmar.
function escolherGemea(res, pontos) {
  if (!(res.gemeas?.length > 1) || res.certeza) return res;
  const ponto = (n) => pontos.get(setDaCarta(n.carta.id)) ?? 0;
  const gemeas = res.notas.filter((n) => res.gemeas.includes(n.carta.id)).sort((a, b) => ponto(b) - ponto(a));
  if (!gemeas.length) return res;
  const [melhor, ...resto] = gemeas;
  const certeza = !!res.grupoCerto && ponto(melhor) >= 3 && resto.every((n) => ponto(n) === 0);
  return { ...res, certeza, notas: [melhor, ...resto, ...res.notas.filter((n) => !res.gemeas.includes(n.carta.id))] };
}
const autoMarcar = () => estado.config.autoMarcar !== false;

// Marca o resultado se tiver certeza (e se o Mestre deixou marcar sozinho)
function registrarResultado(r) {
  if (r.certeza && autoMarcar()) return { ...r, marcada: true, nova: marcarSeNova(r.notas[0].carta) };
  return { ...r, marcada: false };
}

// Reconhece TODAS as cartas de uma imagem (quadro da câmera ou foto da galeria), sem o Mestre escolher
// nada: primeiro vê se é uma carta solta grande; se não, procura as cartas de uma página de fichário.
// Devolve [{ notas, certeza, marcada, nova }] — só das partes onde achou alguma carta.
async function reconhecerImagem(fonte, aoAvisar = () => {}) {
  aoAvisar('🔎 Procurando as cartas…');
  // sem o leitor de texto (não baixou, internet ruim): segue só com o desenho, sem dar erro
  const ocr = async (regiao) => { try { return await lerCarta(await prepararOCR(), fonte, regiao); } catch (e) { console.debug('[foto] sem OCR:', e); return null; } };
  const grande = cartaGrandeNaFoto(fonte);
  let unica = await identificar(fonte, grande, { procurarTamanho: true });
  const r = unica.retangulo;
  const fracao = (q) => ({ x: q.x / fonte.width, y: q.y / fonte.height, w: q.w / fonte.width, h: q.h / fonte.height });
  const sozinha = r && r.d < 99 && (r.w > 0.62 * fonte.width || r.h > 0.62 * fonte.height); // ocupa a imagem quase toda
  if (unica.verso && sozinha) return Object.assign([], { versos: [fracao(r)], semReconhecer: 0 }); // uma carta virada
  // Carta grande na imagem que o desenho não teve coragem de marcar (plástico, reflexo, holo, dourada):
  // a conferência fina com as imagens oficiais decide antes de sair procurando uma página
  if (sozinha && !unica.verso && !unica.certeza && !unica.grupoCerto && unica.visto?.[0]?.dist <= FINA_DIST_MAX) {
    aoAvisar('🔎 Conferindo com as imagens oficiais…');
    const conferida = await conferirFino(fonte, unica);
    if (conferida.finaOk) unica = conferida;
  }
  // desenho reconhecido: uma carta, ou um grupo de gêmeas (mesmo desenho em mais de uma coleção)
  const unicaBoa = unica.certeza || !!unica.grupoCerto;
  // de perto, a carta que enche a imagem conta como UMA: não procura página dentro dela
  const regioes = unicaBoa && sozinha ? null
    : (unicaBoa ? await acharPagina3x3(fonte, r) : null) ?? await acharPagina3x3(fonte);
  // Onde ler o texto de uma carta solta: no retângulo dela (com folga), se o desenho achou onde ela está.
  // Ler o topo da IMAGEM perdia o nome sempre que a carta não enchia a câmera.
  const regiaoTexto = (q, confiavel = false) => {
    if (!q || (!confiavel && q.d > 22)) return FOTO_INTEIRA; // retângulo duvidoso (sai torto): lê a imagem toda
    const m = 0.08, x = Math.max(0, q.x - q.w * m), y = Math.max(0, q.y - q.h * m);
    return { x: x / fonte.width, y: y / fonte.height, w: Math.min(fonte.width - x, q.w * (1 + 2 * m)) / fonte.width, h: Math.min(fonte.height - y, q.h * (1 + 2 * m)) / fonte.height };
  };
  // uma carta solta: gêmeas pelas cartas da coleção; se ainda ficar dúvida, lê o nome/número para desempatar
  // lerTexto: false quando a imagem é uma página (o OCR da imagem inteira não acharia uma carta só)
  // alvo/base: a carta (retângulo e o que o desenho viu nele); por padrão, a maior carta que cabe na imagem
  // exigente: carta achada numa varredura de centenas de pedaços da imagem — sempre aparece uma "parecida por
  // acaso"; só vale com o desenho bem perto ou com o nome lido batendo (nunca marcar carta inventada)
  const cartaSolta = async ({ lerTexto = true, alvo = grande, base = unica, procurarTamanho = true, exigente = false } = {}) => {
    let res = escolherGemea(base, pontosDasColecoes());
    const v = base.visto, rq = base.retangulo ?? v.retangulo;
    const regiao = () => regiaoTexto(exigente ? { ...alvo, d: 0 } : rq, exigente);
    const outra = v.find((x) => x.id !== 'verso' && !(base.gemeas ?? [v[0]?.id]).includes(x.id));
    // certeza apertada (desenho não tão perto, ou pouca folga): confere pelo nome antes de marcar
    const apertada = res.certeza && !res.finaOk && !base.gemeas && v[0] && (v[0].dist >= 19 || (outra?.dist ?? 99) - v[0].dist < 8);
    if (apertada && lerTexto) {
      aoAvisar('🔎 Conferindo o nome da carta…');
      res = await identificar(fonte, alvo, { procurarTamanho, visto: v, lerTexto: () => ocr(regiao()), conferir: true });
    } else if (!res.certeza && res.notas.length && lerTexto && !res.finaOk) {
      aoAvisar('🔎 Lendo o nome da carta…');
      const lida = await identificar(fonte, alvo, { procurarTamanho, visto: v, lerTexto: () => ocr(regiao()) });
      res = lida.certeza ? lida : escolherGemea(lida, pontosDasColecoes());
    }
    if (!res.finaOk) {
      aoAvisar('🔎 Conferindo com as imagens oficiais…');
      const antes = res;
      res = await conferirFino(fonte, res);
      if (!antes.notas.length && !res.finaOk && !res.finaPalpite) res = antes; // nada parecido: como antes (não vai para 📋)
    }
    const forte = (n) => !!n && ((n.dist ?? 99) <= 15 || (n.nome ?? 0) >= 0.7 || (res.finaOk && res.certeza));
    const ok = res.notas.length && (res.certeza || palpiteBom(res)) && (!exigente || forte(res.notas[0]));
    const viSemReconhecer = !ok && res.notas.length > 0;
    return Object.assign(ok ? [{ ...registrarResultado(res), regiao: rq && rq.d < 99 ? fracao(rq) : null }] : [], {
      versos: [], semReconhecer: viSemReconhecer ? 1 : 0,
      naoReconhecidas: viSemReconhecer ? [{ regiao: fracao(rq && rq.d < 99 ? rq : alvo), notas: res.notas }] : [], // vão para 📋 revisar
    });
  };
  // Carta solta pequena na imagem (de longe, ou na mão no meio da sala): a maior carta que cabe na imagem não
  // bate, mas a varredura da página achou uma janela parecida com uma carta. Lê essa janela como carta solta.
  const cartaPequena = async (opcoes) => {
    const m = acharPagina3x3.melhor;
    if (unicaBoa || !m || m.d > 26 || m.h > 0.62 * fonte.height) return null;
    const alvo = { x: m.x, y: m.y, w: m.w, h: m.h };
    const base = await identificar(fonte, alvo, { visto: m.visto ? desempatarPelaCor(fonte, m.visto, await carregarAssinaturas()) : null });
    if (!base.notas.length || base.verso) return null;
    const lida = await cartaSolta({ ...opcoes, alvo, base, procurarTamanho: false, exigente: true });
    return lida.length ? lida : null;
  };
  if (!regioes) return (await cartaPequena()) ?? cartaSolta();
  const lidas = [], versos = [];
  for (let i = 0; i < regioes.length; i++) {
    aoAvisar(regioes.length > 1 ? `🔎 Lendo a carta ${i + 1} de ${regioes.length}…` : '🔎 Lendo a carta…');
    const reg = regioes[i];
    const carta = { x: reg.x * fonte.width, y: reg.y * fonte.height, w: reg.w * fonte.width, h: reg.h * fonte.height };
    if (variacao(amostra(fonte, carta)) < 12) continue; // bolso vazio
    // aproveita o que a busca da página já viu; se não deu certeza, procura de novo na foto cheia
    let res = reg.visto ? await identificar(fonte, carta, { visto: desempatarPelaCor(fonte, reg.visto, await carregarAssinaturas()) }) : null;
    if (!res || (!res.certeza && !res.grupoCerto && !res.verso)) res = await identificar(fonte, carta);
    if (res.verso) { versos.push(reg); continue; } // carta virada: pula
    // gêmeas: primeiro tenta pelas outras cartas; desenho longe demais ou carta pequena na imagem (página
    // inteira): o OCR não lê nada e só atrasaria
    const grandeNaImagem = reg.w >= 0.4;
    const leu = grandeNaImagem && !res.certeza && !res.grupoCerto && res.notas.length > 0 && res.notas[0].dist <= DESENHO_NOME;
    if (leu) res = await identificar(fonte, carta, { visto: res.visto, lerTexto: () => ocr(reg) });
    // com reflexo o desenho pode ficar longe da régua (sem notas): a conferência fina ainda olha as candidatas
    if (res.notas.length || res.visto?.[0]?.dist <= FINA_DIST_MAX) lidas.push({ res, reg, carta, leu, semNotas: !res.notas.length });
  }
  // Gêmeas: escolhe a versão pelas cartas certas desta foto e pelas da coleção; se não der, pelo número
  const pontos = pontosDasColecoes(lidas.filter((x) => x.res.certeza).map((x) => x.res.notas[0].carta.id));
  for (const x of lidas) {
    if (!x.res.gemeas || x.res.certeza) continue;
    x.res = escolherGemea(x.res, pontos);
    if (!x.res.certeza && !x.leu && x.reg.w >= 0.4) {
      const lida = await identificar(fonte, x.carta, { visto: x.res.visto, lerTexto: () => ocr(x.reg) });
      x.res = lida.certeza ? lida : escolherGemea(lida, pontos);
    }
  }
  if (lidas.length) aoAvisar('🔎 Conferindo com as imagens oficiais…');
  await Promise.all(lidas.map(async (x) => { x.res = await conferirFino(fonte, x.res, { maximo: FINA_MAX_PAGINA }); }));
  // sem notas pelo desenho e a conferência fina também não achou nada: era fundo/bolso, não carta (some, como antes)
  for (let i = lidas.length - 1; i >= 0; i--) if (lidas[i].semNotas && !lidas[i].res.finaOk && !lidas[i].res.finaPalpite) lidas.splice(i, 1);
  // Página de verdade tem pelo menos 2 cartas confirmadas (ou versos). Com menos, era uma carta só
  // (de perto, a "página" achada dentro dela é ilusão): fica só com o que tem certeza, sem dividir.
  const confirmadas = lidas.filter((x) => x.res.certeza || palpiteBom(x.res)).length + versos.length;
  if (regioes.length > 1 && confirmadas < 2) {
    const certas = lidas.filter((x) => x.res.certeza);
    if (!certas.length) return cartaSolta({ lerTexto: regioes.length < 4 }); // página de verdade: não lê o texto
    return Object.assign(certas.map((x) => ({ ...registrarResultado(x.res), regiao: x.reg })), { versos: [], semReconhecer: 0 });
  }
  const resultados = lidas.map((x) => ({ ...registrarResultado(x.res), regiao: x.reg }));
  // palpite fraco (desenho pouco parecido) não aparece: melhor não mostrar do que "inventar" carta
  const bons = resultados.filter((x) => x.marcada || palpiteBom(x));
  bons.semReconhecer = resultados.length - bons.length; // cartas que vi mas não reconheci
  bons.naoReconhecidas = resultados.filter((x) => !bons.includes(x)).map((x) => ({ regiao: x.regiao, notas: x.notas }));
  bons.versos = versos;
  return bons;
}

function resumoResultados(resultados, semReconhecer = resultados.semReconhecer ?? 0, viradas = resultados.versos?.length ?? 0) {
  const novas = resultados.filter((r) => r.marcada && r.nova).length;
  const tinha = resultados.filter((r) => r.marcada && !r.nova).length;
  const duvida = resultados.filter((r) => !r.marcada).length;
  const partes = [];
  if (novas) partes.push(`✓ ${plural(novas, 'nova', 'novas')}`);
  if (tinha) partes.push(`👍 ${numero(tinha)} já tinha`);
  if (duvida) partes.push(`${numero(duvida)} para confirmar (toque nela${duvida === 1 ? '' : 's'})`);
  if (semReconhecer) partes.push(`${numero(semReconhecer)} não reconheci (passe uma por uma)`);
  if (viradas) partes.push(`${numero(viradas)} virada${viradas === 1 ? '' : 's'} (verso)`);
  return partes.join(' · ');
}

// ---------- Escâner (câmera ao vivo + galeria) ----------
// Um botão só: a câmera fica aberta e o Mestre aponta para uma carta ou para uma página do fichário.
// Quando a imagem fica parada, lê tudo o que aparece. Também dá para mandar fotos da galeria.
const escaner = { stream: null, ativo: false, ocupado: false, anterior: null, lido: null, paradaDesde: 0, esperarTroca: false, liberarEm: 0, lidas: 0, audio: null, resultados: [] };
// 4:3 é o formato inteiro do sensor (o quadrado de antes recortava e parecia zoom)
const PEDIDO_CAMERA = { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 }, aspectRatio: { ideal: 4 / 3 } }, audio: false };
// Portões antes de ler um quadro. O reconhecimento pelo desenho aguenta imagem um pouco tremida e borrada,
// então os portões só seguram um pouco (para pegar o melhor quadro) e depois deixam passar: com a carta na
// mão a imagem nunca fica parada de verdade, e de perto a câmera do celular desfoca — antes o escâner
// esperava para sempre ("Segure parado" / "Segure firme para focar") e não lia nada.
const NITIDEZ_MINIMA = 18;       // abaixo disso, borrada (nítida dá ~100; borrada leve ~42; de perto, ~20–30)
const PARADA_MS = 350;           // imagem parada por este tempo: lê
const ESPERA_TREMIDA_MS = 1500;  // mão tremendo de leve por mais que isso: lê assim mesmo
const ESPERA_FOCO_MS = 900;      // desfocada por mais que isso: lê assim mesmo
const TEXTO_ESPERANDO = 'Uma carta: no espaço do meio ou de perto, enchendo o guia. Página do fichário (9 ou 4 bolsos): a página inteira. Segure parado 👆';

function statusEscaner(texto) { $('#escStatus').textContent = texto; }
function atualizarContador() { $('#escContador').textContent = plural(escaner.lidas, 'nova', 'novas'); }

async function abrirEscaner() {
  try { escaner.audio ??= new (window.AudioContext || window.webkitAudioContext)(); } catch { /* sem som */ }
  const m = $('#modalEscaner');
  m.abertoEm = Date.now();
  if (!m.open) m.showModal();
  escaner.lidas = 0;
  escaner.resultados = [];
  atualizarContador();
  atualizarRevisar();
  $('#escResultado').hidden = true;
  limparGuia();
  requestAnimationFrame(posicionarGuia);
  if (!estado.series.length) { statusEscaner('Espere o catálogo de coleções carregar, Mestre.'); return; }
  carregarAssinaturas().then(prepararAjudantes).catch(() => {}); // já vai baixando o banco de desenhos e acorda os ajudantes
  carregarCatalogoLocal().catch(() => {}); // e o catálogo próprio (nomes e números)
  if (!navigator.mediaDevices?.getUserMedia) { statusEscaner('Este navegador não deixa usar a câmera aqui. Use 🖼 Galeria para mandar fotos.'); return; }
  statusEscaner('Abrindo a câmera…');
  try {
    // 4:3 é o formato inteiro do sensor (o quadrado de antes recortava e parecia zoom)
    escaner.stream = await navigator.mediaDevices.getUserMedia(PEDIDO_CAMERA);
  } catch {
    statusEscaner('Não consegui abrir a câmera. Permita o acesso nas configurações do navegador — ou use 🖼 Galeria para mandar fotos.');
    return;
  }
  if (!m.open) { pararCamera(); return; }
  const video = $('#escVideo');
  video.srcObject = escaner.stream;
  await video.play().catch(() => {});
  const trilha = escaner.stream.getVideoTracks()[0];
  const pode = trilha?.getCapabilities?.() ?? {};
  $('#escLuz').hidden = !pode.torch;
  // sem zoom e com foco automático contínuo, quando o celular deixa
  const ajustes = {};
  if (pode.zoom && typeof pode.zoom.min === 'number') ajustes.zoom = pode.zoom.min;
  if (pode.focusMode?.includes('continuous')) ajustes.focusMode = 'continuous';
  if (Object.keys(ajustes).length) await trilha.applyConstraints({ advanced: [ajustes] }).catch(() => {});
  escaner.ajustes = ajustes; // a lanterna repete estes ajustes (aplicar só a lanterna desfaria o zoom e o foco)
  escaner.luz = false;
  $('#escLuz').classList.remove('ligada');
  posicionarGuia();
  escaner.ativo = true;
  escaner.anterior = null;
  escaner.lido = null;
  escaner.esperarTroca = false;
  statusEscaner(TEXTO_ESPERANDO);
  lacoEscaner();
}

function pararCamera() {
  escaner.ativo = false;
  escaner.stream?.getTracks().forEach((t) => t.stop());
  escaner.stream = null;
  escaner.quadros = null;
  $('#escVideo').srcObject = null;
}

// O vídeo aparece inteiro na tela (sem cortar), então a área analisada é o quadro todo
const areaVisivel = (video) => ({ x: 0, y: 0, w: video.videoWidth, h: video.videoHeight });

// Guia de enquadramento: 9 bolsos (página 200×279 mm) por cima do vídeo, ocupando quase todo o quadro
function posicionarGuia() {
  const video = $('#escVideo'), guia = $('#escGuia'), caixa = $('#escCamera');
  const W = caixa.clientWidth, H = caixa.clientHeight;
  if (!W || !H) return;
  const vw = video.videoWidth || 3, vh = video.videoHeight || 4;
  const k = Math.min(W / vw, H / vh); // "contain": o vídeo inteiro cabe na tela
  const dw = vw * k, dh = vh * k, dx = (W - dw) / 2, dy = (H - dh) / 2;
  let gh = dh * 0.94, gw = gh * 200 / 279;
  if (gw > dw * 0.94) { gw = dw * 0.94; gh = gw * 279 / 200; }
  const gx = dx + (dw - gw) / 2, gy = dy + (dh - gh) / 2;
  Object.assign(guia.style, { left: `${gx}px`, top: `${gy}px`, width: `${gw}px`, height: `${gh}px` });
  escaner.guia = { x: (gx - dx) / dw, y: (gy - dy) / dh, w: gw / dw, h: gh / dh }; // em frações do quadro
}

// Em qual dos 9 espaços do guia fica o centro de uma região (frações do quadro); -1 se fora
function espacoDoGuia(regiao) {
  const g = escaner.guia;
  if (!g || !regiao) return -1;
  const cx = regiao.x + regiao.w / 2, cy = regiao.y + regiao.h / 2;
  if (cx < g.x || cy < g.y || cx > g.x + g.w || cy > g.y + g.h) return -1;
  return Math.min(2, Math.floor((cy - g.y) / g.h * 3)) * 3 + Math.min(2, Math.floor((cx - g.x) / g.w * 3));
}
function estadoGuia(classe) { $('#escGuia').className = `esc-guia ${classe}`.trim(); }
function limparGuia() { estadoGuia(''); $('#escGuia').removeAttribute('data-inteira'); $$('#escGuia .esc-slot').forEach((el) => { el.className = 'esc-slot'; }); }
// Pinta os espaços: verde = marcada, amarelo = dúvida, cinza = verso
function pintarGuia(resultados, versos = [], { somar = false } = {}) {
  const guia = $('#escGuia'), espacos = $$('#escGuia .esc-slot');
  if (!somar) { espacos.forEach((el) => { el.className = 'esc-slot'; }); guia.removeAttribute('data-inteira'); }
  // carta de perto (mais alta que 2 espaços): o guia inteiro vira um espaço só, com a cor do resultado
  const g = escaner.guia;
  const deperto = g && [...resultados.map((r) => [r.regiao, r.marcada ? 'ok' : 'duvida']), ...versos.map((v) => [v, 'verso'])].find(([q]) => q && q.h > 0.6 * g.h);
  if (deperto) { guia.dataset.inteira = deperto[1]; return; }
  for (const v of versos) { const i = espacoDoGuia(v); if (i >= 0) espacos[i].className = 'esc-slot verso'; }
  for (const r of resultados) {
    const i = espacoDoGuia(r.regiao);
    if (i >= 0 && !(somar && espacos[i].classList.contains('ok'))) espacos[i].className = `esc-slot ${r.marcada ? 'ok' : 'duvida'}`;
  }
}

// Miniatura cinza 24×34 de um pedaço da imagem: serve para ver se está parada e se tem algo ali
function amostra(fonte, a) {
  const ctx = canvasReusado(amostra, 24, 34);
  ctx.drawImage(fonte, a.x, a.y, a.w, a.h, 0, 0, 24, 34);
  const d = ctx.getImageData(0, 0, 24, 34).data;
  const g = new Float32Array(24 * 34);
  for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  return g;
}
const diferenca = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
// Nitidez: diferença de cada pixel para os vizinhos (imagem tremida/desfocada dá número baixo)
function nitidez(fonte, a = { x: 0, y: 0, w: fonte.width, h: fonte.height }) {
  const L = 200, A = Math.max(1, Math.round(L * a.h / a.w));
  const ctx = canvasReusado(nitidez, L, A);
  ctx.drawImage(fonte, a.x, a.y, a.w, a.h, 0, 0, L, A);
  const d = ctx.getImageData(0, 0, L, A).data;
  const g = (x, y) => { const i = (y * L + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
  // usa as bordas mais fortes (percentil 90): fundo liso (mesa, fichário) não conta como "borrado"
  const v = [];
  for (let y = 1; y < A - 1; y += 2) for (let x = 1; x < L - 1; x += 2) v.push(Math.abs(4 * g(x, y) - g(x - 1, y) - g(x + 1, y) - g(x, y - 1) - g(x, y + 1)));
  v.sort((p, q) => p - q);
  return v[Math.floor(v.length * 0.9)] ?? 0;
}
function variacao(g) { let m = 0; for (const v of g) m += v; m /= g.length; let s = 0; for (const v of g) s += (v - m) ** 2; return Math.sqrt(s / g.length); }

// Diferença (0 a 255, média por ponto da miniatura, sem o brilho geral) entre a imagem agora e a da última
// leitura a partir da qual é outra cena (outra carta ou outra página): com a imagem parada e com a carta na mão.
// Calibrado com as fotos do Mestre: a mesma carta tremendo (até 5% e brilho ±20%) muda até ~23 em 95% das
// vezes; outra carta muda de ~29 para cima.
const MUDOU_CENA = 16, MUDOU_CENA_MEXENDO = 26;
function novaCena() { escaner.esperarTroca = false; escaner.tentativas = 0; escaner.lido = null; escaner.quadros = null; limparGuia(); }

// Juntar quadros (tira o reflexo): quando a mão mexe um pouquinho, o reflexo do plástico anda e o desenho fica.
// De cada ponto fica o quadro mais escuro (reflexo é claro). Só junta quadros da mesma cena e quase no mesmo
// lugar (senão a carta sai borrada). Usado nas releituras, quando a 1ª leitura não reconheceu tudo.
// Nos testes (plástico + holo + reflexos): com 3 quadros, de 222 para 263 cartas certas em 357.
const JUNTAR_MAX = 10;         // diferença máxima (miniatura) entre os quadros juntados
const JUNTAR_LARGURA = 1280;   // os quadros guardados são reduzidos para isso (memória e tempo no celular)
function quadroReduzido(cv) {
  const k = Math.min(1, JUNTAR_LARGURA / Math.max(cv.width, cv.height));
  if (k === 1) return cv;
  const r = document.createElement('canvas');
  r.width = Math.round(cv.width * k); r.height = Math.round(cv.height * k);
  const ctx = r.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cv, 0, 0, r.width, r.height);
  return r;
}
function juntarQuadros(quadros) {
  const { width: W, height: H } = quadros[0];
  const ds = quadros.map((q) => q.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(W, H), o = img.data;
  for (let i = 0; i < o.length; i += 4) {
    let k = 0, m = 1e9;
    for (let q = 0; q < ds.length; q++) { const v = ds[q][i] + ds[q][i + 1] + ds[q][i + 2]; if (v < m) { m = v; k = q; } }
    const d = ds[k]; o[i] = d[i]; o[i + 1] = d[i + 1]; o[i + 2] = d[i + 2]; o[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

// Diferença entre duas miniaturas sem contar o brilho geral: a câmera ajusta a exposição sozinha (ainda mais
// com flash e plástico brilhante), e isso não é a carta mexendo
function diferencaForma(a, b) {
  let ma = 0, mb = 0;
  for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; }
  ma /= a.length; mb /= b.length;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - ma - (b[i] - mb));
  return s / a.length;
}
const media = (g) => { let m = 0; for (const v of g) m += v; return m / g.length; };

// Reabre só a câmera (o painel de cartas lidas continua): quando a imagem para de chegar
async function reabrirCamera() {
  escaner.stream?.getTracks().forEach((t) => t.stop());
  try {
    escaner.stream = await navigator.mediaDevices.getUserMedia(PEDIDO_CAMERA);
    const video = $('#escVideo');
    video.srcObject = escaner.stream;
    await video.play().catch(() => {});
    if (escaner.ajustes && Object.keys(escaner.ajustes).length) await escaner.stream.getVideoTracks()[0]?.applyConstraints({ advanced: [escaner.ajustes] }).catch(() => {});
    escaner.luz = false;
    $('#escLuz').classList.remove('ligada');
  } catch (e) { console.error(e); statusEscaner('A câmera parou. Feche o escâner e abra de novo.'); }
}

async function lacoEscaner() {
  const video = $('#escVideo');
  let pretos = 0;
  while (escaner.ativo) {
    await new Promise((ok) => setTimeout(ok, 150));
    escaner.tique = Date.now(); // o 🔄 vê por aqui se o laço está vivo
    if (!escaner.ativo || escaner.ocupado || !video.videoWidth) continue;
    try {
      const area = areaVisivel(video);
      const atual = amostra(video, area);
      const agora = Date.now();
      // tudo preto com o vídeo rodando: o canvas foi perdido ou a câmera parou de mandar imagem
      if (variacao(atual) < 1 && media(atual) < 3) {
        pretos++;
        if (pretos === 6) esquecerCanvas();
        if (pretos === 40) { statusEscaner('📷 Reabrindo a câmera…'); await reabrirCamera(); }
        continue;
      }
      pretos = 0;
      const mudou = escaner.anterior ? diferencaForma(atual, escaner.anterior) : 99;
      escaner.anterior = atual;
      const parada = mudou <= 8;
      // Troca de cena: longe do quadro da última leitura em 2 quadros seguidos (uma tremida forte sozinha não
      // conta). Com a imagem parada a régua é mais fina (chegar devagar numa carta solta também é troca); com
      // a carta na mão tremendo, a mesma carta muda até ~23 e outra carta muda de ~29 para cima.
      if (escaner.lido) {
        const longe = diferencaForma(atual, escaner.lido) > (parada ? MUDOU_CENA : MUDOU_CENA_MEXENDO);
        escaner.longe = longe ? (escaner.longe ?? 0) + 1 : 0;
        if (escaner.longe >= 2) { escaner.longe = 0; novaCena(); }
      }
      if (!parada) {
        escaner.paradaDesde = agora;
        // movimento grande (passando de uma carta para outra): espera; tremor (carta na mão): espera um pouco
        // por um quadro parado e depois lê assim mesmo
        if (mudou > MUDOU_CENA_MEXENDO || escaner.mexendoDesde == null) escaner.mexendoDesde = agora;
        if (agora - escaner.mexendoDesde < ESPERA_TREMIDA_MS) {
          if (agora - escaner.mexendoDesde > 700 && !escaner.esperarTroca) statusEscaner('✋ Segure parado…');
          continue;
        }
      } else escaner.mexendoDesde = null;
      if (escaner.esperarTroca && agora < escaner.liberarEm) continue;
      if (parada && agora - escaner.paradaDesde < PARADA_MS) continue;
      if (variacao(atual) < 14) { statusEscaner(TEXTO_ESPERANDO); continue; } // nada na frente da câmera
      if (nitidez(video, area) < NITIDEZ_MINIMA) {
        escaner.borradaDesde ??= agora;
        if (agora - escaner.borradaDesde < ESPERA_FOCO_MS) { statusEscaner('📷 Focando… segure firme'); continue; }
      }
      escaner.borradaDesde = null;
      escaner.mexendoDesde = null;
      escaner.ocupado = true;
      escaner.ocupadoDesde = agora;
      // a miniatura do quadro lido, tirada do MESMO jeito que a do laço (do vídeo direto): tirada de outro canvas
      // ela sai com cor um pouco diferente, e a cena parada parecia sempre outra (lia sem parar e travava)
      escaner.lido = atual;
      try { await lerQuadro(video, area); } catch (e) {
        // deu erro: espera a cena mudar (ou o 🔄) em vez de tentar de novo sem parar
        console.error(e);
        escaner.esperarTroca = true; escaner.liberarEm = Infinity; escaner.tentativas = 0; estadoGuia('');
        statusEscaner('Deu um erro na leitura. Mexa a carta ou toque em 🔄 para tentar de novo.');
      } finally { escaner.ocupado = false; }
    } catch (e) { console.error(e); } // erro fora da leitura: o laço continua vivo
  }
}

async function lerQuadro(video, area) {
  const releitura = escaner.tentativas > 0; // mesma cena, lendo de novo para completar
  if (!releitura) limparGuia();
  estadoGuia('lendo');
  const quadro = document.createElement('canvas');
  quadro.width = Math.round(area.w); quadro.height = Math.round(area.h);
  quadro.getContext('2d', { willReadFrequently: true }).drawImage(video, area.x, area.y, area.w, area.h, 0, 0, quadro.width, quadro.height);
  // Releitura da mesma cena: junta com os quadros anteriores (até 3) para tirar o reflexo que anda
  let cv = quadro;
  const reduzido = quadroReduzido(quadro);
  const anteriores = releitura ? (escaner.quadros ?? []).filter((q) => q.cv.width === reduzido.width && q.cv.height === reduzido.height && diferencaForma(q.mini, escaner.lido) <= JUNTAR_MAX) : [];
  if (anteriores.length) {
    statusEscaner('🔎 Juntando quadros para tirar o reflexo…');
    cv = juntarQuadros([reduzido, ...anteriores.map((q) => q.cv)]);
  }
  escaner.quadros = [{ cv: reduzido, mini: escaner.lido }, ...(escaner.quadros ?? [])].slice(0, 2);
  const resultados = await reconhecerImagem(cv, statusEscaner);
  if (!escaner.ativo) return;
  prepararRecortes(cv, resultados);
  anotarNoDiario(cv, resultados, 'camera');
  escaner.esperarTroca = true; // não lê de novo até a imagem mudar (trocar a carta ou virar a página)
  estadoGuia('');
  pintarGuia(resultados, resultados.versos, { somar: releitura });
  // Contagem da cena inteira (todas as leituras da mesma imagem; a mesma carta conta uma vez só)
  if (!releitura) escaner.cena = { novas: 0, tinha: 0, duvida: 0, viradas: 0, ids: new Set(), regioes: [] };
  const c = escaner.cena;
  const entraram = resultados.length ? mostrarNoEscaner(resultados) : [];
  for (const r of resultados) {
    if (r.regiao) c.regioes.push(r.regiao);
    const id = r.notas[0]?.carta.id;
    if (!id || c.ids.has(id)) continue;
    if (r.marcada) { c.ids.add(id); c[entraram.includes(r) && r.nova ? 'novas' : 'tinha']++; }
    else {
      // dúvida que já estava no painel (lida de novo): conta como dúvida, ou como "já tinha" se o Mestre já confirmou
      const noPainel = escaner.resultados.find((x) => x.notas[0]?.carta.id === id);
      c.ids.add(id);
      c[noPainel?.marcada ? 'tinha' : 'duvida']++;
    }
  }
  c.viradas = Math.max(c.viradas, resultados.versos?.length ?? 0);
  // Sobrou carta sem reconhecer e a imagem continua parada? Lê de novo sozinho (até 2 vezes a mais):
  // cada leitura acerta cartas diferentes, e o painel só ganha as novas.
  // faltam = cartas vistas nesta leitura que ainda não foram reconhecidas em nenhuma leitura da cena
  const vistas = resultados.length + (resultados.semReconhecer ?? 0);
  const faltam = Math.max(0, Math.min(resultados.semReconhecer ?? 0, vistas - c.ids.size));
  const tentarDeNovo = (faltam > 0 || (!resultados.length && !c.viradas)) && (escaner.tentativas ?? 0) < 2;
  escaner.tentativas = tentarDeNovo ? (escaner.tentativas ?? 0) + 1 : 0;
  escaner.liberarEm = tentarDeNovo ? Date.now() + 900 : Infinity;
  // Fim da cena: as cartas que nenhuma leitura reconheceu vão para 📋 revisar
  if (!tentarDeNovo && resultados.naoReconhecidas?.length) {
    const mesmoLugar = (a, b) => b && Math.abs(a.x + a.w / 2 - b.x - b.w / 2) < a.w / 2 && Math.abs(a.y + a.h / 2 - b.y - b.h / 2) < a.h / 2;
    c.guardadas = await guardarParaRevisar(cv, resultados.naoReconhecidas.filter((x) => x.regiao && !c.regioes.some((q) => mesmoLugar(x.regiao, q)))).catch(() => 0);
  }
  const dicaRevisar = c.guardadas ? ' A foto ficou em 📋 para você escolher a certa.' : '';
  if (!(c.novas + c.tinha + c.duvida)) {
    if (c.viradas) statusEscaner(`${textoContagem(c, 0)}. Vire a carta para eu ler a frente.`);
    else if (tentarDeNovo) statusEscaner('🔎 Procurando… segure parado.');
    else statusEscaner(faltam > 1 ? `Vi ${faltam} cartas mas não reconheci.${dicaRevisar || ' Aproxime ou passe uma por uma.'}` : `Não reconheci.${dicaRevisar || ' Enquadre a carta (ou a página inteira) de frente, sem reflexo, e segure firme.'}`);
    return;
  }
  statusEscaner(`${textoContagem(c, faltam)}. ${tentarDeNovo ? 'Segure mais um pouco…' : `Pode passar a próxima!${dicaRevisar}`}`);
}

// Texto do resultado da cena: novas, já tinha, dúvidas, não reconhecidas e viradas
function textoContagem(c, faltam) {
  const partes = [];
  if (c.novas) partes.push(`✓ ${plural(c.novas, 'nova', 'novas')}`);
  if (c.tinha) partes.push(`👍 ${numero(c.tinha)} já tinha`);
  if (c.duvida) partes.push(`${numero(c.duvida)} para confirmar (toque nela${c.duvida === 1 ? '' : 's'})`);
  if (faltam) partes.push(`${numero(faltam)} não reconheci (passe uma por uma)`);
  if (c.viradas) partes.push(`${numero(c.viradas)} virada${c.viradas === 1 ? '' : 's'} (verso)`);
  return partes.join(' · ');
}

// Fotos da galeria: lê cada uma com o mesmo reconhecimento da câmera
async function escanearGaleria(arquivos) {
  if (!arquivos.length) return;
  if (!estado.series.length) { statusEscaner('Espere o catálogo de coleções carregar, Mestre.'); return; }
  while (escaner.ocupado) await new Promise((ok) => setTimeout(ok, 200)); // espera a câmera terminar
  escaner.ocupado = true;
  limparGuia();
  const todos = [];
  let semReconhecer = 0, viradas = 0, guardadas = 0;
  try {
    for (let i = 0; i < arquivos.length; i++) {
      const prefixo = arquivos.length > 1 ? `🖼 Foto ${i + 1} de ${arquivos.length}: ` : '🖼 ';
      const bmp = await createImageBitmap(arquivos[i]);
      const lidos = await reconhecerImagem(bmp, (t) => statusEscaner(prefixo + t));
      prepararRecortes(bmp, lidos);
      anotarNoDiario(bmp, lidos, 'galeria');
      guardadas += await guardarParaRevisar(bmp, lidos.naoReconhecidas).catch(() => 0);
      semReconhecer += lidos.semReconhecer ?? 0;
      viradas += lidos.versos?.length ?? 0;
      todos.push(...lidos);
      bmp.close?.();
    }
  } catch (e) {
    console.error(e);
    statusEscaner(`Deu erro: ${e.message}. Verifique a internet e tente de novo.`);
  } finally {
    escaner.ocupado = false;
    escaner.esperarTroca = true;
    escaner.liberarEm = Infinity;
  }
  const dicaRevisar = guardadas ? ` ${guardadas === 1 ? 'A foto da que não reconheci ficou' : `As fotos das ${guardadas} que não reconheci ficaram`} em 📋 para você escolher a certa.` : '';
  if (todos.length) { mostrarNoEscaner(todos); statusEscaner(`${resumoResultados(todos, semReconhecer, viradas)}.${dicaRevisar}`); }
  else if (guardadas) statusEscaner(`Não reconheci.${dicaRevisar}`);
  else statusEscaner('Não achei carta nessa foto. Tente outra, de frente e sem reflexo.');
}

function bipe(nova = true) {
  vibrar(nova ? [30, 40, 30] : 20);
  const a = escaner.audio;
  if (!a) return;
  try {
    a.resume?.();
    const o = a.createOscillator(), g = a.createGain();
    o.frequency.value = nova ? 1320 : 660; g.gain.value = 0.08;
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + 0.12);
  } catch { /* sem som */ }
}

// Painel embaixo: as cartas lidas. Marcadas em verde; as de dúvida (amarelo) abrem as opções.
// Junta ao painel o que ainda não está nele (a mesma carta lida de novo não repete). Devolve as que entraram.
function mostrarNoEscaner(resultados) {
  const noPainel = new Set(escaner.resultados.map((r) => r.notas[0]?.carta.id));
  const novos = resultados.filter((r) => !noPainel.has(r.notas[0]?.carta.id));
  if (!novos.length) return novos;
  escaner.lidas += novos.filter((r) => r.marcada && r.nova).length;
  atualizarContador();
  bipe(novos.some((r) => r.marcada && r.nova));
  escaner.resultados = [...novos, ...escaner.resultados]; // acumula a sessão toda (mais novas primeiro)
  desenharPainelEscaner();
  return novos;
}

function desenharPainelEscaner() {
  const caixa = $('#escResultado');
  const resultados = escaner.resultados;
  caixa.hidden = !resultados.length;
  caixa.replaceChildren();
  resultados.forEach((r, i) => {
    const b = document.createElement('button');
    b.className = `esc-opcao ${r.marcada ? 'ok' : 'duvida'}`;
    const leg = document.createElement('span');
    leg.textContent = r.marcada ? (r.nova ? '✓ nova' : '👍 tinha') : '? toque';
    b.append(criarImagemCarta(r.notas[0].carta, { prioridade: true }), leg);
    b.title = descreverCarta(r.notas[0]);
    b.onclick = () => mostrarOpcoes(i);
    caixa.appendChild(b);
  });
}

// Opções de uma carta lida: escolher outra (se for dúvida ou se errou) ou desfazer
function mostrarOpcoes(i) {
  const r = escaner.resultados[i];
  const caixa = $('#escResultado');
  caixa.replaceChildren();
  const voltar = document.createElement('button');
  voltar.className = 'esc-botao';
  voltar.textContent = '←';
  voltar.title = 'Voltar';
  voltar.onclick = desenharPainelEscaner;
  caixa.appendChild(voltar);
  // ✕: não é nenhuma destas — tira da lista (e desmarca, se tinha marcado agora)
  const nenhuma = document.createElement('button');
  nenhuma.className = 'esc-nenhuma';
  nenhuma.innerHTML = '✕<span>Nenhuma</span>';
  nenhuma.title = 'Não é nenhuma destas: tirar da lista';
  nenhuma.onclick = () => {
    // nenhuma destas: o escâner aprende que uma foto assim não é nenhuma delas
    aprender(r.recorte, r.notas.slice(0, 5).map((n) => ({ id: n.carta.id, sinal: -1 })), 'nenhuma', r.notas);
    if (r.marcada && r.nova) {
      definirQtd(r.notas[0].carta.id, 0, r.notas[0].carta);
      escaner.lidas = Math.max(0, escaner.lidas - 1);
      atualizarContador();
    }
    escaner.resultados.splice(i, 1);
    desenharPainelEscaner();
    statusEscaner('Tirei da lista. Pode passar a próxima!');
  };
  caixa.appendChild(nenhuma);
  const opcoes = r.notas.slice(0, 5);
  // gêmeas (mesmo desenho, coleções diferentes): mostra a coleção embaixo para separar uma da outra
  const repetida = (x) => opcoes.some((y) => y !== x && y.carta.name === x.carta.name);
  statusEscaner(r.gemeas?.length > 1 && !r.marcada ? 'Mesmo desenho em mais de uma coleção: toque na sua (veja o número no canto de baixo da carta) — ou ✕ se não for nenhuma.'
    : r.marcada ? 'Era outra? Toque na certa, ⌨ para digitar o código (MEP 115) ou ✕. O escâner aprende com a sua escolha.' : 'Qual é a sua? Toque na certa, ⌨ para digitar o código (MEP 115) ou ✕ se não for nenhuma.');
  for (const x of opcoes) {
    const o = document.createElement('button');
    o.className = 'esc-opcao';
    const l = document.createElement('span');
    l.textContent = `#${x.carta.localId}`;
    o.append(criarImagemCarta(x.carta, { prioridade: true }), l);
    if (repetida(x)) {
      const c = document.createElement('span');
      c.className = 'esc-colecao';
      c.textContent = estado.infoSets.get(setDaCarta(x.carta.id))?.name ?? setDaCarta(x.carta.id);
      o.append(c);
    }
    o.title = descreverCarta(x);
    o.onclick = () => escolher(x);
    caixa.appendChild(o);
  }
  // ⌨ Código: nenhuma das parecidas? O Mestre digita o código do canto de baixo da carta ("MEP 115")
  const codigo = document.createElement('button');
  codigo.className = 'esc-nenhuma esc-codigo';
  codigo.innerHTML = '⌨<span>Código</span>';
  codigo.title = 'Digitar o código do canto de baixo da carta (ex: MEP 115)';
  codigo.onclick = async () => {
    const texto = prompt('Código e número do canto de baixo da carta (ex: MEP 115, PFL 042):');
    if (!texto?.trim()) return;
    const achadas = await cartasPeloCodigo(texto).catch(() => []);
    if (!achadas.length) { statusEscaner(`Não achei "${texto.trim()}". Confira o código (as letras na caixinha) e o número.`); return; }
    if (achadas.length === 1) { escolher({ carta: achadas[0], dist: r.visto?.distDe?.(achadas[0].id) ?? null }); return; }
    // o mesmo código em mais de uma coleção: mostra as opções
    escaner.resultados[i] = { ...r, primeira: r.primeira ?? r.notas[0], notas: [...achadas.map((c) => ({ carta: c, dist: null })), ...r.notas] };
    mostrarOpcoes(i);
  };
  nenhuma.after(codigo); // logo depois do ✕, sem precisar rolar
  function escolher(x) {
    const antiga = r.primeira ?? r.notas[0]; // a que o escâner tinha achado
    const trocou = r.marcada && x.carta.id !== antiga.carta.id;
    // marcou a errada sozinho agora há pouco: desmarca
    if (trocou && r.nova) { definirQtd(antiga.carta.id, 0, antiga.carta); escaner.lidas = Math.max(0, escaner.lidas - 1); }
    // o escâner aprende: é esta (e, se tinha marcado outra, não é aquela)
    aprender(r.recorte, [{ id: x.carta.id, sinal: 1 }, ...(trocou ? [{ id: antiga.carta.id, sinal: -1 }] : [])], trocou ? 'trocou' : 'confirmou', r.notas);
    const nova = marcarSeNova(x.carta);
    if (nova) escaner.lidas++;
    atualizarContador();
    bipe(nova);
    escaner.resultados[i] = { notas: [x, ...r.notas.filter((y) => y !== x)], marcada: true, nova, recorte: r.recorte };
    desenharPainelEscaner();
    statusEscaner(`${nova ? '✓ Marcada!' : '👍 Você já tem esta.'}${r.recorte ? ' 🧠 Aprendi com essa foto.' : ''} Pode passar a próxima.`);
  }
}

$('#modalEscaner').addEventListener('close', pararCamera);
// O guia acompanha o vídeo: quando o vídeo muda de formato ou a área da câmera muda de tamanho
// (o painel de cartas aparecendo embaixo encolhe a câmera e o vídeo sobe)
$('#escVideo').addEventListener('loadedmetadata', posicionarGuia);
$('#escVideo').addEventListener('resize', posicionarGuia);
if ('ResizeObserver' in window) new ResizeObserver(() => posicionarGuia()).observe($('#escCamera'));
else window.addEventListener('resize', () => { if ($('#modalEscaner').open) posicionarGuia(); });
// 🔄 Ler de novo: esquece a última leitura e lê o que está na câmera assim que a imagem ficar parada
$('#escDeNovo').onclick = () => {
  if (!escaner.ativo) { statusEscaner('A câmera não está aberta. Use 🖼 Galeria para mandar fotos.'); return; }
  esquecerCanvas();
  if (escaner.ocupado && Date.now() - (escaner.ocupadoDesde ?? 0) > 25000) escaner.ocupado = false; // leitura presa
  if (Date.now() - (escaner.tique ?? 0) > 2000) lacoEscaner(); // o laço tinha parado: liga de novo
  escaner.esperarTroca = false;
  escaner.tentativas = 0;
  escaner.liberarEm = 0;
  escaner.paradaDesde = Date.now() - 600;
  statusEscaner(escaner.ocupado ? '🔄 Já estou lendo… espera um pouquinho.' : '🔄 Lendo de novo… segure parado.');
};
$('#escGaleria').onchange = (e) => { escanearGaleria([...e.target.files]); e.target.value = ''; };
// Lanterna: cada celular aceita de um jeito. Tenta os dois, junto com o zoom e o foco já ajustados, e confere
// se ligou mesmo; se o navegador não deixar, avisa (antes falhava calado e parecia que o botão não funcionava).
async function ligarLanterna(ligar) {
  const t = escaner.stream?.getVideoTracks()[0];
  if (!t) return false;
  for (const pedido of [{ advanced: [{ ...escaner.ajustes, torch: ligar }] }, { advanced: [{ torch: ligar }] }, { torch: ligar }]) {
    try { await t.applyConstraints(pedido); } catch { continue; }
    const ficou = t.getSettings?.().torch;
    if (ficou === ligar || ficou === undefined) return true;
  }
  return false;
}
$('#escLuz').onclick = async () => {
  const b = $('#escLuz');
  const ligar = !escaner.luz;
  if (await ligarLanterna(ligar)) {
    escaner.luz = ligar;
    b.classList.toggle('ligada', ligar);
    b.setAttribute('aria-pressed', String(ligar));
  } else avisar('Este celular não deixou o navegador ligar a lanterna. 😕 Tente perto de uma luz.', 5000);
};

// Voltando para a aba (depois de mandar um print, por exemplo): o celular pode ter perdido os canvas e parado
// a câmera. Recria os canvas e, se a câmera parou, abre de novo.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !escaner.ativo) return;
  esquecerCanvas();
  const t = escaner.stream?.getVideoTracks()[0];
  if (!t || t.readyState === 'ended') reabrirCamera();
});

// ---------- Aprender com o Mestre ----------
// Recorte da carta (com margem), em JPEG: aparece no 📋 e serve para aprender depois.
// q: a carta em pixels da fonte. ret: a carta dentro do recorte, em frações (fx, fy, fw, fh).
function recortarCarta(fonte, q, largura = 360) {
  const m = 0.06;
  const sx = Math.max(0, q.x - q.w * m), sy = Math.max(0, q.y - q.h * m);
  const sw = Math.min(fonte.width, q.x + q.w * (1 + m)) - sx, sh = Math.min(fonte.height, q.y + q.h * (1 + m)) - sy;
  if (!(sw >= 20 && sh >= 20)) return null;
  const k = Math.min(1, largura / sw);
  const cv = document.createElement('canvas');
  cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
  cv.getContext('2d').drawImage(fonte, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  return { cv, foto: cv.toDataURL('image/jpeg', 0.8), ret: { fx: (q.x - sx) / sw, fy: (q.y - sy) / sh, fw: q.w / sw, fh: q.h / sh } };
}
// Cada carta lida leva o recorte dela: se o Mestre corrigir no painel, o escâner aprende com essa foto
function prepararRecortes(fonte, resultados) {
  for (const r of resultados) {
    const q = r.retangulo;
    if (!q || q.d >= 99) continue;
    const rc = recortarCarta(fonte, q);
    if (rc) r.recorte = { foto: rc.foto, ret: rc.ret };
  }
}
// Impressão da foto alinhada com a carta certa: testa recortes em volta do retângulo da carta e fica com o
// mais parecido com a impressão oficial dela (a busca tinha se alinhado com a carta ERRADA).
async function impressaoNaFoto(recorte, id) {
  const img = new Image();
  img.src = recorte.foto;
  await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight, rt = recorte.ret;
  const base = { x: rt.fx * W, y: rt.fy * H, w: rt.fw * W, h: rt.fh * H };
  const [ax, ay, aw, ah] = AREA_ARTE;
  const janela = (c) => assinaturaArte(img, c.x + ax * c.w, c.y + ay * c.h, aw * c.w, ah * c.h).slice();
  const banco = await carregarAssinaturas();
  const i = banco.indice.get(id);
  if (i == null || id === 'verso') return janela(base); // carta sem impressão oficial: fica com o retângulo achado
  const oficial = banco.hashes.subarray(i * 4, i * 4 + 4);
  let melhor = { d: 99, h: null };
  for (const e of [0.94, 0.97, 1, 1.03, 1.06]) for (const p of [1, 1.06]) {
    for (let dy = -0.05; dy <= 0.0501; dy += 0.0125) for (let dx = -0.05; dx <= 0.0501; dx += 0.0125) {
      const w = base.w * e * p, h = base.h * e;
      const c = { x: base.x + (base.w - w) / 2 + dx * base.w, y: base.y + (base.h - h) / 2 + dy * base.h, w, h };
      const hc = janela(c), d = distanciaArte(hc, oficial);
      if (d < melhor.d) melhor = { d, h: hc };
    }
  }
  return melhor.d <= 36 ? melhor.h : janela(base); // longe demais da oficial: o alinhamento não é confiável
}
// Ensina ao escâner o que o Mestre escolheu (sinal 1 = é esta; −1 = não é esta) e anota no relatório
async function aprender(recorte, escolhas, origem, notas = []) {
  if (!recorte || !escolhas.length) return;
  try {
    const registro = [];
    for (const { id, sinal } of escolhas) {
      const h = sinal > 0 ? await impressaoNaFoto(recorte, id) : await impressaoNaFoto(recorte, null);
      ensinar(h, id, sinal, origem);
      registro.push({ id, sinal, impressao: hexAssinatura(h) });
    }
    const retornos = (await revisar.get('retornos')) ?? [];
    retornos.unshift({ quando: Date.now(), origem, foto: recorte.foto, ret: recorte.ret, escolhas: registro,
      parecidas: notas.slice(0, 5).map((n) => ({ id: n.carta?.id ?? n.id, dist: n.dist ?? null, nome: n.nome ?? null })) });
    await revisar.set('retornos', retornos.slice(0, RETORNOS_MAX));
  } catch (e) { console.debug('[foto] não aprendeu:', e); }
}
// Diário das leituras (para o relatório): a imagem lida, pequena, e o que o escâner achou nela
async function anotarNoDiario(fonte, resultados, origem) {
  if (!resultados.length && !resultados.semReconhecer && !resultados.versos?.length) return;
  try {
    const k = Math.min(1, 560 / Math.max(fonte.width, fonte.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(fonte.width * k); cv.height = Math.round(fonte.height * k);
    cv.getContext('2d').drawImage(fonte, 0, 0, cv.width, cv.height);
    const fr = (q) => (q ? [q.x / fonte.width, q.y / fonte.height, q.w / fonte.width, q.h / fonte.height].map((v) => +v.toFixed(3)) : null);
    const cartas = (lista) => lista.slice(0, 5).map((n) => [n.carta.id, n.dist ?? null, n.nome ? +n.nome.toFixed(2) : 0]);
    const diario = (await revisar.get('diario')) ?? [];
    diario.unshift({
      quando: Date.now(), versao: VERSAO, origem, foto: cv.toDataURL('image/jpeg', 0.6),
      lidas: resultados.map((r) => ({ certeza: !!r.certeza, marcada: !!r.marcada, cor: r.corErrada ? 'errada' : r.corFraca ? 'fraca' : null, fina: r.fina ?? null,
        lugar: fr(r.retangulo?.d < 99 ? r.retangulo : null), parecidas: cartas(r.notas) })),
      naoReconhecidas: (resultados.naoReconhecidas ?? []).map((x) => ({ lugar: x.regiao ? [x.regiao.x, x.regiao.y, x.regiao.w, x.regiao.h].map((v) => +v.toFixed(3)) : null, parecidas: cartas(x.notas ?? []) })),
      versos: resultados.versos?.length ?? 0,
    });
    await revisar.set('diario', diario.slice(0, DIARIO_MAX));
  } catch (e) { console.debug('[foto] diário:', e); }
}

// ---------- Cartas para revisar ----------
// O escâner viu a carta mas não reconheceu: guarda a foto (e as parecidas pelo desenho) para o Mestre
// escolher a certa depois (📋 no escâner, ou em ⚙). As corrigidas também ficam guardadas para exportar:
// fotos com a resposta certa servem para calibrar o reconhecimento.
const revisar = criarKV('pokecolecao-revisar');
const REVISAR_MAX = 60, CORRIGIDAS_MAX = 200, RETORNOS_MAX = 120, DIARIO_MAX = 30;
const hexAssinatura = (h) => [...h].map((v) => v.toString(16).padStart(8, '0')).join('');
const lerAssinatura = (t) => Uint32Array.from({ length: 4 }, (_, k) => parseInt(t.slice(k * 8, k * 8 + 8), 16));
const cartaMinima = (c) => ({ id: c.id, name: c.name, localId: c.localId ?? null, image: c.image ?? null, semImagem: !!c.semImagem });

// Recorta e guarda as cartas não reconhecidas (regiões em frações da imagem). Devolve quantas entraram.
async function guardarParaRevisar(fonte, lista) {
  if (!lista?.length) return 0;
  const pendentes = (await revisar.get('pendentes')) ?? [];
  let novas = 0;
  for (const { regiao, notas } of lista) {
    const rc = recortarCarta(fonte, { x: regiao.x * fonte.width, y: regiao.y * fonte.height, w: regiao.w * fonte.width, h: regiao.h * fonte.height });
    if (!rc) continue;
    const assinatura = assinaturaArte(rc.cv, 0, 0, rc.cv.width, rc.cv.height);
    // a mesma carta vista de novo (outra leitura, outra foto) não repete
    if (pendentes.some((p) => p.assinatura && distanciaArte(assinatura, lerAssinatura(p.assinatura)) <= 14)) continue;
    pendentes.unshift({
      id: `${Date.now()}-${novas}`, quando: Date.now(), foto: rc.foto, ret: rc.ret, assinatura: hexAssinatura(assinatura),
      palpites: (notas ?? []).slice(0, 4).map((n) => ({ ...cartaMinima(n.carta), dist: n.dist ?? null })),
    });
    novas++;
  }
  if (novas) {
    await revisar.set('pendentes', pendentes.slice(0, REVISAR_MAX));
    await atualizarRevisar();
    const b = $('#escRevisar');
    b.classList.remove('pulsar'); void b.offsetWidth; b.classList.add('pulsar');
  }
  return novas;
}

async function atualizarRevisar() {
  const n = ((await revisar.get('pendentes')) ?? []).length;
  $('#escRevisar').hidden = !n;
  $('#escRevisarN').textContent = n;
  $('#txtRevisar').textContent = n ? `${plural(n, 'foto', 'fotos')} de cartas que o escâner viu e não reconheceu.`
    : 'Nenhuma. Quando o escâner vir uma carta e não reconhecer, a foto dela aparece aqui para você escolher a certa.';
  $('#btnRevisar').disabled = !n;
}

async function abrirRevisar() {
  const m = $('#modalRevisar');
  m.abertoEm = Date.now();
  await desenharRevisar();
  if (!m.open) m.showModal();
}

async function desenharRevisar() {
  const pendentes = (await revisar.get('pendentes')) ?? [];
  const lista = $('#revLista');
  lista.replaceChildren();
  if (!pendentes.length) { lista.innerHTML = '<p class="sub">Tudo revisado! 🎉</p>'; return; }
  for (const p of pendentes) lista.appendChild(itemRevisar(p));
}

function itemRevisar(p) {
  const el = document.createElement('div');
  el.className = 'rev-item';
  el.innerHTML = `<img class="rev-foto" alt="Foto da carta"><div class="rev-corpo"><p class="sub rev-quando"></p><div class="rev-opcoes"></div>
    <input class="rev-busca" type="search" placeholder="Nome (Pikachu) ou código (MEP 115)" enterkeyhint="search"><div class="rev-opcoes rev-achadas"></div>
    <button class="rev-descartar">🗑 Descartar</button></div>`;
  el.querySelector('.rev-foto').src = p.foto;
  el.querySelector('.rev-quando').textContent = `Vista em ${dataBR(new Date(p.quando).toISOString())}.${p.palpites.length ? ' Parecidas:' : ''}`;
  const parecidas = el.querySelector('.rev-opcoes');
  for (const c of p.palpites) parecidas.appendChild(botaoRevisar(c, p));
  const busca = el.querySelector('.rev-busca'), achadas = el.querySelector('.rev-achadas');
  let espera;
  busca.oninput = () => { clearTimeout(espera); espera = setTimeout(() => buscarNaRevisao(busca.value, achadas, p), 450); };
  busca.onkeydown = (e) => { if (e.key === 'Enter') { clearTimeout(espera); buscarNaRevisao(busca.value, achadas, p); } };
  el.querySelector('.rev-descartar').onclick = () => tirarDaRevisao(p.id);
  return el;
}

function botaoRevisar(c, p) {
  const b = document.createElement('button');
  b.className = 'rev-carta';
  const nome = document.createElement('b');
  nome.textContent = c.name;
  const info = estado.infoSets.get(setDaCarta(c.id));
  const leg = document.createElement('span');
  leg.textContent = `#${c.localId ?? numeroDaCarta(c.id)}${info ? ` · ${info.name}` : ''}`;
  b.append(criarImagemCarta(c), nome, leg);
  b.title = `É esta: ${c.name}`;
  b.onclick = () => escolherNaRevisao(p, c);
  return b;
}

async function buscarNaRevisao(termo, caixa, p) {
  termo = termo.trim();
  if (termo.length < 2) { caixa.replaceChildren(); return; }
  caixa.innerHTML = '<p class="sub">Buscando…</p>';
  const peloCodigo = await cartasPeloCodigo(termo).catch(() => []);
  if (peloCodigo.length) { caixa.replaceChildren(...peloCodigo.map((c) => botaoRevisar(c, p))); return; }
  const q = `/cards?name=${encodeURIComponent(termo)}`;
  const [a, b] = await Promise.all([api(q).catch(() => []), estado.config.idioma === 'en' ? [] : api(q, { idioma: 'en' }).catch(() => [])]);
  const vistas = new Set();
  const cartas = [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]
    .filter((c) => c?.id && !vistas.has(c.id) && vistas.add(c.id) && !estado.infoSets.get(setDaCarta(c.id))?.digital);
  const ordem = (c) => estado.ordemSet.get(setDaCarta(c.id)) ?? 1e9; // coleções mais novas primeiro
  cartas.sort((x, y) => ordem(x) - ordem(y));
  caixa.replaceChildren();
  if (!cartas.length) { caixa.innerHTML = '<p class="sub">Nada com esse nome.</p>'; return; }
  for (const c of cartas.slice(0, 30)) caixa.appendChild(botaoRevisar(c, p));
}

async function escolherNaRevisao(p, c) {
  cartasConhecidas.set(c.id, c);
  const nova = qtdDe(c.id) === 0;
  if (nova) definirQtd(c.id, 1, c);
  // a carta certa, na foto do Mestre: o escâner aprende (retângulo da carta dentro do recorte; nas fotos
  // guardadas antes da v1.17.0, a margem padrão de 6%)
  const m = 0.06 / 1.12;
  aprender({ foto: p.foto, ret: p.ret ?? { fx: m, fy: m, fw: 1 / 1.12, fh: 1 / 1.12 } }, [{ id: c.id, sinal: 1 }], 'revisar', p.palpites?.map((x) => ({ id: x.id, dist: x.dist })));
  const corrigidas = (await revisar.get('corrigidas')) ?? [];
  corrigidas.unshift({ ...p, certa: c.id, corrigidaEm: Date.now() });
  await revisar.set('corrigidas', corrigidas.slice(0, CORRIGIDAS_MAX));
  await tirarDaRevisao(p.id);
  vibrar(nova ? [30, 40, 30] : 20);
  avisar(nova ? `✓ ${c.name} entrou na coleção` : `👍 ${c.name}: você já tinha`);
}

async function tirarDaRevisao(id) {
  await revisar.set('pendentes', ((await revisar.get('pendentes')) ?? []).filter((x) => x.id !== id));
  await atualizarRevisar();
  await desenharRevisar();
}

// Relatório do escâner: tudo o que serve para o Claude melhorar o reconhecimento — as leituras recentes (foto e
// o que o escâner achou), as correções do Mestre (foto e carta certa), o que ele aprendeu e as fotos para revisar.
// O Mestre manda o arquivo no chat do Claude; ferramentas/aprender.js junta o aprendizado em dados/aprendidas.txt.
async function exportarRelatorio() {
  const [diario, retornos, pendentes, corrigidas] = await Promise.all(['diario', 'retornos', 'pendentes', 'corrigidas'].map(async (k) => (await revisar.get(k)) ?? []));
  const aprendizado = lerAprendizado();
  if (!diario.length && !retornos.length && !pendentes.length && !corrigidas.length && !aprendizado.length) { avisar('Ainda não tem nada no relatório: use o escâner primeiro. 📷'); return; }
  const dados = { app: 'PokéColeção', tipo: 'relatorio-escaner', versao: VERSAO, exportadoEm: new Date().toISOString(),
    aparelho: { navegador: navigator.userAgent, tela: `${screen.width}×${screen.height}@${devicePixelRatio}`, nucleos: navigator.hardwareConcurrency ?? null },
    fotosReconhecidas: estado.config.fotosReconhecidas ?? 0, aprendizado, retornos, diario, pendentes, corrigidas };
  const nome = `pokecolecao-relatorio-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json`;
  const texto = JSON.stringify(dados);
  // no celular: abre o "Compartilhar" (dá para mandar direto para o app do Claude); senão, baixa o arquivo
  try {
    const arquivo = new File([texto], nome, { type: 'application/json' });
    if (navigator.canShare?.({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: 'Relatório do escâner', text: 'Relatório do escâner da PokéColeção' });
      avisar('Relatório enviado! 📤');
      return;
    }
  } catch (e) { if (e?.name === 'AbortError') return; }
  baixarArquivo(nome, texto);
  avisar('Relatório salvo! Mande o arquivo para o Claude. 📤', 4000);
}

$('#escRevisar').onclick = abrirRevisar;
$('#btnRevisar').onclick = abrirRevisar;
$('#btnExportarRevisar').onclick = exportarRelatorio;
atualizarRevisar();

// ---------- Eventos gerais ----------
$('.marca').onclick = (e) => { e.preventDefault(); irPara(''); };
$('#btnFoto').onclick = abrirEscaner;
$('#btnConfig').onclick = abrirConfig;

document.querySelectorAll('[data-fechar]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
// Toque no fundo escuro fecha (ignorando o "clique" que sobra ao soltar o dedo depois de segurar a carta)
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => {
  if (e.target === d && Date.now() - (d.abertoEm ?? 0) > 400) d.close();
}));

$('.nav-inferior').onclick = (e) => {
  const b = e.target.closest('[data-nav]');
  if (!b) return;
  vibrar(8);
  const n = b.dataset.nav;
  if (n === 'inicio') irPara('');
  else if (n === 'colecoes') ($('#lateral').classList.contains('aberta') ? fecharMenu() : abrirMenu());
  else if (n === 'foto') abrirEscaner();
  else if (n === 'busca') { if (estado.modo === 'busca') $('#buscaCarta').focus(); else irPara('#busca'); }
  else if (n === 'config') abrirConfig();
};

$('#telaInicio').addEventListener('click', (e) => {
  const alvo = e.target.closest('[data-set], [data-acao], [data-carta]');
  if (!alvo) return;
  if (alvo.dataset.set) irPara('#' + encodeURIComponent(alvo.dataset.set));
  else if (alvo.dataset.carta) {
    const r = recentes().find((x) => x.id === alvo.dataset.carta);
    if (r) abrirModalCarta(r);
  } else acao(alvo.dataset.acao);
});

$('#formBuscaInicio').onsubmit = (e) => {
  e.preventDefault();
  const termo = $('#buscaInicio').value.trim();
  if (termo.length < 2) { avisar('Digite pelo menos 2 letras, Mestre.'); return; }
  $('#buscaInicio').value = '';
  $('#buscaInicio').blur();
  irPara('#busca=' + encodeURIComponent(termo));
};

$('#listaSeries').onclick = (e) => {
  const b = e.target.closest('[data-set], [data-recarregar]');
  if (!b) return;
  if (b.dataset.set) irPara('#' + encodeURIComponent(b.dataset.set));
  else { $('#listaSeries').innerHTML = '<div class="esq-linha"></div><div class="esq-linha"></div><div class="esq-linha"></div>'; carregarSeries(); }
};
// No PC, passar o mouse numa coleção já começa a baixar as cartas dela
$('#listaSeries').addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const b = e.target.closest('[data-set]');
  if (!b || b.dataset.pre) return;
  b.dataset.pre = '1';
  setTimeout(() => { if (b.matches(':hover')) carregarSet(b.dataset.set).catch(() => {}); }, 120);
});

$$('.chips [data-fs]').forEach((b) => {
  b.onclick = () => {
    $$('.chips [data-fs]').forEach((x) => x.classList.toggle('ativo', x === b));
    estado.filtroSets = b.dataset.fs;
    desenharSeries();
  };
});
$('#buscaSet').oninput = desenharSeries;
$$('[data-fechar-menu]').forEach((b) => (b.onclick = fecharMenu));
$('#veu').onclick = fecharMenu;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharMenu(); });
celular.addEventListener('change', () => { if (!celular.matches) { fecharMenu(); if (listaDesatualizada) desenharSeriesAgora(); } });

// Arrastar a gaveta para a esquerda fecha
(() => {
  let x0 = null;
  const lat = $('#lateral');
  lat.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  lat.addEventListener('touchend', (e) => {
    if (x0 !== null && x0 - e.changedTouches[0].clientX > 70) fecharMenu();
    x0 = null;
  });
})();

// Botão "voltar ao topo"
window.addEventListener('scroll', () => { $('#btnTopo').hidden = window.scrollY < 800; }, { passive: true });
$('#btnTopo').onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });

let tempoBusca;
$('#buscaCarta').oninput = (e) => {
  if (estado.modo === 'set') { aplicarFiltro(); return; }
  const termo = e.target.value.trim();
  clearTimeout(tempoBusca);
  if (termo.length >= 3) {
    tempoBusca = setTimeout(() => {
      history.replaceState(null, '', '#busca=' + encodeURIComponent(termo));
      abrirBusca(termo);
    }, 500);
  }
};
$('#buscaCarta').onkeydown = (e) => {
  const termo = e.target.value.trim();
  if (e.key !== 'Enter' || termo.length < 2) return;
  clearTimeout(tempoBusca);
  if (celular.matches) e.target.blur(); // fecha o teclado do celular
  if (estado.modo === 'busca') {
    history.replaceState(null, '', '#busca=' + encodeURIComponent(termo));
    abrirBusca(termo);
  } else {
    irPara('#busca=' + encodeURIComponent(termo));
  }
};

$$('.filtros button').forEach((b) => {
  b.onclick = () => {
    $$('.filtros button').forEach((x) => x.classList.toggle('ativo', x === b));
    estado.filtro = b.dataset.filtro;
    aplicarFiltro();
  };
});

window.addEventListener('hashchange', rota);

// ---------- Início ----------
aplicarAparencia();
carregarSeries(); // lista de coleções guardada: aparece já na primeira pintura (na 1ª visita, baixa em segundo plano)
$('#txtVersao').textContent = `PokéColeção v${VERSAO}`;
$('#txtVersaoRodape').textContent = `PokéColeção v${VERSAO}`;
atualizarTotal();
rota();           // abre a tela do link (início, coleção ou busca) sem esperar a lista de coleções
abrindo = false;
