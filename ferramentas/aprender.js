// Junta o aprendizado dos relatórios do escâner (⚙ → 📤 Relatório do escâner) em dados/aprendidas.txt.
// Assim o que o Mestre ensinou num aparelho (fotos reais das cartas dele, com o plástico e a luz de casa)
// passa a valer no site para todo mundo.
//
// Uso:
//   node ferramentas/aprender.js relatorio1.json [relatorio2.json …] [--resumo]
//
// --resumo: só mostra o que tem nos relatórios (leituras, correções, confusões), sem mudar nada.
//
// Formato de dados/aprendidas.txt: uma linha por foto ensinada.
//   "id impressão"  = esta foto é esta carta (entra no banco como mais uma impressão da carta);
//   "-id impressão" = uma foto assim NÃO é esta carta (o escâner tira a carta da lista).
// A impressão é a mesma do banco (assinaturaArte no app.js: 128 bits em hexadecimal).
const fs = require('fs');
const path = require('path');

const ARQUIVO = path.resolve(__dirname, '..', 'dados', 'aprendidas.txt');
const args = process.argv.slice(2);
const soResumo = args.includes('--resumo');
const relatorios = args.filter((a) => !a.startsWith('--'));
if (!relatorios.length) { console.error('Uso: node ferramentas/aprender.js relatorio.json [...] [--resumo]'); process.exit(1); }

const bits = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const ler = (t) => Array.from({ length: 4 }, (_, k) => parseInt(t.slice(k * 8, k * 8 + 8), 16) >>> 0);
const dist = (a, b) => { const x = ler(a), y = ler(b); let d = 0; for (let k = 0; k < 4; k++) d += bits((x[k] ^ y[k]) >>> 0); return d; };
const valida = (h) => /^[0-9a-f]{32}$/.test(h ?? '');

// o que já está no arquivo
const texto = fs.existsSync(ARQUIVO) ? fs.readFileSync(ARQUIVO, 'utf8') : '';
const cabecalho = texto.split('\n').filter((l) => l.startsWith('#'));
const itens = texto.split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => {
  const [idSinal, h] = l.trim().split(/\s+/);
  return { id: idSinal.replace(/^-/, ''), sinal: idSinal.startsWith('-') ? -1 : 1, h };
});
const antes = itens.length;

let novos = 0, repetidos = 0, contradicoes = 0;
for (const arq of relatorios) {
  const r = JSON.parse(fs.readFileSync(arq, 'utf8'));
  console.log(`\n== ${path.basename(arq)} (v${r.versao}, ${r.exportadoEm}) ==`);
  console.log(`  ${r.aparelho?.navegador ?? '?'}`);
  console.log(`  leituras no diário: ${r.diario?.length ?? 0} · correções: ${r.retornos?.length ?? 0} · aprendizado: ${r.aprendizado?.length ?? 0} · para revisar: ${r.pendentes?.length ?? 0} · revisadas: ${r.corrigidas?.length ?? 0}`);
  // confusões: o que o escâner achou × o que o Mestre escolheu
  for (const x of r.retornos ?? []) {
    const certas = x.escolhas.filter((e) => e.sinal > 0).map((e) => e.id), erradas = x.escolhas.filter((e) => e.sinal < 0).map((e) => e.id);
    const achou = (x.parecidas ?? []).slice(0, 3).map((p) => `${p.id}${p.dist != null ? ` d${p.dist}` : ''}`).join(', ');
    console.log(`  [${x.origem}] ${certas.length ? `é ${certas.join(', ')}` : ''}${erradas.length ? `${certas.length ? '; ' : ''}não é ${erradas.join(', ')}` : ''}  (o escâner achou: ${achou || '—'})`);
  }
  for (const a of r.aprendizado ?? []) {
    if (!valida(a.h) || !a.id || ![1, -1].includes(a.sinal)) continue;
    if (itens.some((x) => x.id === a.id && x.sinal === a.sinal && dist(x.h, a.h) <= 4)) { repetidos++; continue; }
    // o mesmo aparelho já resolve contradições (a última escolha vale); entre aparelhos, a nova substitui
    const contra = itens.filter((x) => x.id === a.id && x.sinal !== a.sinal && dist(x.h, a.h) <= 10);
    if (contra.length) { contradicoes += contra.length; for (const c of contra) itens.splice(itens.indexOf(c), 1); }
    itens.push({ id: a.id, sinal: a.sinal, h: a.h });
    novos++;
  }
}

console.log(`\naprendidas.txt: ${antes} → ${itens.length} (${novos} novas, ${repetidos} repetidas, ${contradicoes} contraditórias trocadas)`);
if (soResumo) { console.log('(--resumo: nada foi gravado)'); process.exit(0); }
const linhas = itens.map((x) => `${x.sinal < 0 ? '-' : ''}${x.id} ${x.h}`);
fs.writeFileSync(ARQUIVO, `${[...cabecalho, ...linhas].join('\n')}\n`);
console.log(`gravado: ${ARQUIVO}`);
