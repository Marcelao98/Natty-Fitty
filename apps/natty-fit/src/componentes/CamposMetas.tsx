import { formatar as f, kcalMinima, lerNumero, ritmoMaximo, sugerirKcal, validarMetas, type Perfil, type Sexo } from '@natty-fit/core';
import { useDados } from '../estado.tsx';

export interface ValoresMetas { metaPeso: string; ritmoSemanal: number; metaKcal: string }

export function valoresIniciais(p: Perfil): ValoresMetas {
  return {
    metaPeso: p.metaPeso != null ? String(p.metaPeso).replace('.', ',') : '',
    ritmoSemanal: p.ritmoSemanal ?? 0.5,
    metaKcal: p.metaKcal != null ? String(p.metaKcal) : '',
  };
}

export function converter(v: ValoresMetas) {
  return { metaPeso: lerNumero(v.metaPeso) ?? undefined, ritmoSemanal: v.ritmoSemanal, metaKcal: lerNumero(v.metaKcal) ?? undefined };
}

/** Campos de meta com os limites de segurança aplicados ao vivo. */
export function CamposMetas({ v, set, sexo, alturaCm }: { v: ValoresMetas; set: (v: ValoresMetas) => void; sexo?: Sexo; alturaCm?: number }) {
  const { resumo: r } = useDados();
  const atual = r.mediaAtual ?? r.ultimoPeso?.kg;
  const max = atual ? Math.floor(ritmoMaximo(atual) * 20) / 20 : 0.75;
  const problemas = validarMetas(converter(v), { pesoAtual: atual, alturaCm, sexo });
  const erro = (c: string) => problemas.find(p => p.campo === c);
  const sugestao = r.gasto ? sugerirKcal(r.gasto.kcal, v.ritmoSemanal, sexo) : null;
  const ritmo = Math.min(v.ritmoSemanal, max);

  return (
    <div className="campos">
      <label className="campo">
        <span>Peso-alvo</span>
        <div className="entrada"><input inputMode="decimal" value={v.metaPeso} placeholder={atual ? f(Math.round(atual - 5)) : '75,0'} onChange={e => set({ ...v, metaPeso: e.target.value })} /><em>kg</em></div>
        {erro('metaPeso') ? <small className="erro">{erro('metaPeso')!.mensagem}</small> : atual ? <small>Hoje sua média é {f(atual)} kg.</small> : null}
      </label>

      <label className="campo">
        <span>Ritmo por semana <b>{f(ritmo, 2)} kg</b></span>
        <input type="range" min={0.1} max={max} step={0.05} value={ritmo} onChange={e => set({ ...v, ritmoSemanal: Number(e.target.value) })} />
        <small>De 0,1 até {f(max, 2)} kg por semana. Acima disso eu não acompanho.</small>
      </label>

      <label className="campo">
        <span>Meta de calorias por dia</span>
        <div className="entrada"><input inputMode="numeric" value={v.metaKcal} placeholder={sugestao ? String(sugestao) : '2000'} onChange={e => set({ ...v, metaKcal: e.target.value })} /><em>kcal</em></div>
        {erro('metaKcal') ? <small className="erro">{erro('metaKcal')!.mensagem}</small>
          : sugestao ? <small>Pelo seu gasto estimado ({Math.round(r.gasto!.kcal).toLocaleString('pt-BR')} kcal), sugiro <button type="button" className="link" onClick={() => set({ ...v, metaKcal: String(sugestao) })}>{sugestao.toLocaleString('pt-BR')} kcal</button>.</small>
            : <small>Ainda não sei seu gasto. Depois de umas 3 semanas de registros eu sugiro um número. Mínimo: {kcalMinima(sexo).toLocaleString('pt-BR')}.</small>}
      </label>
    </div>
  );
}

export function metasValidas(v: ValoresMetas, ctx: { pesoAtual?: number; alturaCm?: number; sexo?: Sexo }) {
  return validarMetas(converter(v), ctx).length === 0;
}
