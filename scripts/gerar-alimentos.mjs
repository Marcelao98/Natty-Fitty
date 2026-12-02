// Gera a base de alimentos do Natty Fit a partir dos arquivos OFICIAIS:
//   data/fontes/taco.xlsx                          TACO 4ª ed. (NEPA/UNICAMP)
//   data/fontes/medidas/tabelamedidas_bd.xls       IBGE POF 2008-2009, Tabela de medidas referidas
// Baixe com:  pnpm alimentos:baixar   ·   Gere com:  pnpm alimentos:gerar
// Saída: packages/core/src/alimentos/dados/{taco,medidas}.json
import { mkdirSync, writeFileSync } from 'node:fs';
import XLSX from 'xlsx';

const OUT = 'packages/core/src/alimentos/dados';
mkdirSync(OUT, { recursive: true });
const num = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : v === 'Tr' ? 0 : null);

// ---------- TACO ----------
const taco = XLSX.utils.sheet_to_json(XLSX.readFile('data/fontes/taco.xlsx').Sheets['CMVCol taco3'], { header: 1, defval: '' });
const alimentos = [];
/** Linhas que a TACO traz mas que NÃO entram na base. Nunca descartar em silêncio: o leite de vaca sumiu assim. */
const descartados = [];
let categoria = '';
for (const l of taco.slice(3)) {
  if (typeof l[0] === 'string' && l[0].trim() && !l[1]) { if (!/^(Número|Alimento)/.test(l[0].trim())) categoria = l[0].trim(); continue; }
  if (typeof l[0] !== 'number' || !l[1]) continue;
  const kcal = num(l[3]);
  if (kcal == null) { descartados.push(`${l[0]} ${String(l[1]).trim()} (energia = ${JSON.stringify(l[3])})`); continue; }
  alimentos.push({
    id: l[0], nome: String(l[1]).trim().replace(/\s+/g, ' '), cat: categoria,
    kcal, prot: num(l[5]), gord: num(l[6]), carb: num(l[8]), fibra: num(l[9]),
  });
}

// ---------- IBGE medidas ----------
const IGNORAR = new Set(['GRAMA', 'QUILO', 'MILILITRO', 'LITRO', '']);
const med = XLSX.utils.sheet_to_json(XLSX.readFile('data/fontes/medidas/tabelamedidas_bd.xls').Sheets['Tab_Medidas Caseiras'], { header: 1, defval: '' });
const grupos = new Map();
for (const l of med.slice(4)) {
  if (!l[0] || IGNORAR.has(String(l[5]).trim()) || typeof l[8] !== 'number') continue;
  const nome = String(l[1]).trim(), prep = String(l[3]).trim();
  const chave = `${l[0]}|${l[2]}`;
  if (!grupos.has(chave)) grupos.set(chave, { n: nome, ...(prep && prep !== 'NAO SE APLICA' ? { p: prep } : {}), m: {} });
  grupos.get(chave).m[String(l[5]).trim()] = l[8];
}
const medidas = [...grupos.values()];

// Conferência: o que ficou de fora e o que ficou sem macros precisa ser visto por uma pessoa.
const semMacros = alimentos.filter(a => a.prot == null || a.gord == null || a.carb == null);
if (descartados.length) console.warn(`ATENÇÃO: ${descartados.length} linha(s) da TACO ficaram FORA da base (energia não numérica):\n  ${descartados.join('\n  ')}`);
if (semMacros.length) console.warn(`ATENÇÃO: ${semMacros.length} alimento(s) sem algum macro:\n  ${semMacros.map(a => `${a.id} ${a.nome}`).join('\n  ')}`);
if (process.argv.includes('--estrito') && (descartados.length || semMacros.length)) { console.error('Modo --estrito: abortado, nada foi gravado.'); process.exit(1); }

writeFileSync(`${OUT}/taco.json`, JSON.stringify(alimentos));
writeFileSync(`${OUT}/medidas.json`, JSON.stringify(medidas));
console.log(`TACO: ${alimentos.length} alimentos · IBGE: ${medidas.length} alimentos/preparos com medidas`);
