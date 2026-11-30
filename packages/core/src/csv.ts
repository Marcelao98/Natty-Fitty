import { lerData } from './datas.ts';
import { lerNumero } from './numeros.ts';
import type { Registro } from './tipos.ts';
import { normalizar } from './calculos.ts';

export type Campo = 'data' | 'peso' | 'kcal' | 'nota';
export type Mapeamento = Partial<Record<Campo, number>>;

export interface LinhaIgnorada { linha: number; motivo: string; conteudo: string }

export interface ResultadoImportacao {
  registros: Registro[];
  ignoradas: LinhaIgnorada[];
  cabecalho: string[];
  mapeamento: Mapeamento;
  separador: string;
  /** datas que apareceram mais de uma vez (a última linha vence) */
  duplicadas: string[];
}

/** Divide o texto CSV em linhas e células, respeitando aspas. */
export function lerCSV(texto: string, sep?: string): { linhas: string[][]; separador: string } {
  const t = texto.replace(/^﻿/, '');
  const primeira = t.split(/\r?\n/, 1)[0] ?? '';
  const separador = sep ?? detectarSeparador(primeira);
  const linhas: string[][] = [];
  let cel = '', lin: string[] = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { cel += '"'; i++; }
      else if (c === '"') aspas = false;
      else cel += c;
    } else if (c === '"') aspas = true;
    else if (c === separador) { lin.push(cel); cel = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      lin.push(cel); linhas.push(lin); lin = []; cel = '';
    } else cel += c;
  }
  if (cel !== '' || lin.length) { lin.push(cel); linhas.push(lin); }
  return { linhas: linhas.filter(l => l.some(c => c.trim() !== '')), separador };
}

function detectarSeparador(linha: string): string {
  const fora = linha.replace(/"[^"]*"/g, '');
  const cands = [';', '\t', ','];
  return cands.map(s => [s, fora.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Adivinha qual coluna é qual pelo nome. Colunas de média (avg, media) são ignoradas. */
export function detectarColunas(cabecalho: string[]): Mapeamento {
  const m: Mapeamento = {};
  const regras: [Campo, RegExp][] = [
    ['data', /^(data|date|dia|day)\b/],
    ['peso', /^(peso|weight|massa|kg)\b/],
    ['kcal', /^(calorias?|kcal|cal|calories|energia|ingestao)\b/],
    ['nota', /^(notas?|obs|observac|notes?|coment)/],
  ];
  cabecalho.forEach((h, i) => {
    const n = semAcento(h);
    if (/avg|media|mean|movel|7d/.test(n)) return;
    for (const [campo, re] of regras) if (m[campo] == null && re.test(n)) { m[campo] = i; break; }
  });
  return m;
}

const PESO_ESTIMADO = /peso\s+(estimado|assumido|aproximado)|\(estimado\)/i;

export function importarCSV(texto: string, opcoes: { mapeamento?: Mapeamento; separador?: string } = {}): ResultadoImportacao {
  const { linhas, separador } = lerCSV(texto, opcoes.separador);
  const cabecalho = (linhas[0] ?? []).map(h => h.trim());
  const mapeamento = { ...detectarColunas(cabecalho), ...opcoes.mapeamento };
  const ignoradas: LinhaIgnorada[] = [];
  const vistos = new Set<string>(), duplicadas = new Set<string>();
  const registros: Registro[] = [];

  if (mapeamento.data == null) {
    return { registros, cabecalho, mapeamento, separador, duplicadas: [], ignoradas: [{ linha: 1, motivo: 'Não achei a coluna de data.', conteudo: cabecalho.join(separador) }] };
  }
  linhas.slice(1).forEach((cels, k) => {
    const nLinha = k + 2;
    const get = (c: Campo) => (mapeamento[c] != null ? (cels[mapeamento[c]!] ?? '').trim() : '');
    const bruto = cels.join(separador);
    const data = lerData(get('data'));
    if (!data) { ignoradas.push({ linha: nLinha, motivo: `Data inválida: "${get('data')}"`, conteudo: bruto }); return; }
    const peso = lerNumero(get('peso'));
    const kcal = lerNumero(get('kcal'));
    const nota = get('nota') || undefined;
    if (peso != null && (peso < 20 || peso > 400)) { ignoradas.push({ linha: nLinha, motivo: `Peso fora do normal: ${peso}`, conteudo: bruto }); return; }
    if (kcal != null && (kcal < 0 || kcal > 20000)) { ignoradas.push({ linha: nLinha, motivo: `Calorias fora do normal: ${kcal}`, conteudo: bruto }); return; }
    if (peso == null && kcal == null && !nota) { ignoradas.push({ linha: nLinha, motivo: 'Linha sem peso nem calorias', conteudo: bruto }); return; }
    if (vistos.has(data)) duplicadas.add(data);
    vistos.add(data);
    const r: Registro = { data };
    if (peso != null) r.peso = peso;
    if (kcal != null) r.kcal = kcal;
    if (nota) r.nota = nota;
    if (peso != null && nota && PESO_ESTIMADO.test(nota)) r.pesoEstimado = true;
    registros.push(r);
  });
  return { registros: normalizar(registros), ignoradas, cabecalho, mapeamento, separador, duplicadas: [...duplicadas] };
}

const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Exporta no formato padrão do Natty Fit (que o próprio importador lê de volta). */
export function exportarCSV(rs: Registro[]): string {
  const linhas = ['Data,Peso,Calorias,Notas,PesoEstimado'];
  for (const r of normalizar(rs)) {
    linhas.push([r.data, r.peso ?? '', r.kcal ?? '', esc(r.nota ?? ''), r.pesoEstimado ? 'sim' : ''].join(','));
  }
  return linhas.join('\n') + '\n';
}
