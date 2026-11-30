import { useState, type ReactNode } from 'react';
import { aplicar, dadosDeExemplo, hoje, lerNumero, type Sexo } from '@natty-fit/core';
import { useDados } from '../estado.tsx';
import { ImportarCSV } from '../componentes/ImportarCSV.tsx';
import { CamposMetas, converter, metasValidas, valoresIniciais, type ValoresMetas } from '../componentes/CamposMetas.tsx';
import { Texto } from '../componentes/Chat.tsx';
import { emTauri } from '../cerebro.ts';

type Passo = 'inicio' | 'importar' | 'zero' | 'perfil' | 'metas' | 'ia';
const TRATAMENTOS = ['mestre', 'mestra', 'chefe', 'comandante', 'capitã', 'capitão'];

export function BoasVindas() {
  const { armazem, perfil, resumo, recarregar, salvarPerfil, aviso, ligarIa, ia } = useDados();
  const [pularMetas, setPularMetas] = useState(false);
  const [passo, setPasso] = useState<Passo>('inicio');
  const [peso, setPeso] = useState('');
  const [trat, setTrat] = useState(perfil.tratamento);
  const [sexo, setSexo] = useState<Sexo | undefined>(perfil.sexo);
  const [altura, setAltura] = useState(perfil.alturaCm ? String(perfil.alturaCm) : '');
  const [metas, setMetas] = useState<ValoresMetas>(valoresIniciais(perfil));
  const t = trat || 'mestre';

  async function exemplo() {
    await armazem.limpar();
    await armazem.salvarVarios(dadosDeExemplo());
    await recarregar();
    await salvarPerfil({ configurado: true, metaPeso: 76, metaKcal: 1900, ritmoSemanal: 0.4, criadoEm: hoje(), exemplo: true });
    aviso('Dados de exemplo carregados. Apague em Ajustes quando quiser começar de verdade.');
  }
  async function salvarPesoInicial() {
    const kg = lerNumero(peso);
    if (kg == null || kg < 20 || kg > 400) return;
    await armazem.salvar({ data: hoje(), peso: kg });
    await recarregar();
    setPasso('perfil');
  }
  async function concluir(pular = false) {
    const alturaCm = lerNumero(altura) ?? undefined;
    await salvarPerfil({ tratamento: t, sexo, alturaCm, configurado: true, exemplo: false, criadoEm: hoje(), ...(pular ? {} : converter(metas)) });
  }

  const fala: Record<Passo, string> = {
    inicio: 'Olá. Eu sou a Natty. Fui encontrada num lugar estranho e agora estou aprendendo educação física e nutrição básica. Posso cuidar dos seus números de peso e calorias. Como quer começar?',
    importar: 'Se você já anota seus dados numa planilha, me entregue o CSV. Eu leio tudo e mostro o que entendi antes de guardar.',
    zero: 'Começar do zero também é um bom começo. Qual é o seu peso hoje? Pode ser aproximado.',
    perfil: 'Como prefere que eu te chame? E, se quiser, me conte sexo e altura. Uso isso só pra manter as metas seguras.',
    metas: aplicar('Agora a meta, {t}. Eu não aceito metas extremas: prefiro um ritmo que dure.', t),
    ia: aplicar('Última coisa, {t}. Posso usar a IA que já existe neste computador (Claude Code, Codex ou OpenCode) para entender frases livres, como "o almoço foi um PF com arroz e bife". As calorias continuam vindo da tabela TACO, nunca da IA. Se uma IA atingir o limite, eu troco sozinha.', t),
  };

  let corpo: ReactNode;
  if (passo === 'inicio') corpo = (
    <div className="opcoes">
      <button className="opcao" onClick={() => setPasso('importar')}><span className="opcao-i">⇪</span><b>Importar meu histórico</b><span>Tenho um CSV com peso e calorias</span></button>
      <button className="opcao" onClick={() => setPasso('zero')}><span className="opcao-i">✦</span><b>Começar do zero</b><span>Ainda não tenho dados anotados</span></button>
      <button className="opcao fraca" onClick={exemplo}><span className="opcao-i">◌</span><b>Só explorar</b><span>Ver o app com dados fictícios</span></button>
    </div>
  );
  else if (passo === 'importar') corpo = <ImportarCSV cancelar={() => setPasso('inicio')} aoConcluir={n => { aviso(`${n} dias importados.`); setPasso('perfil'); }} />;
  else if (passo === 'zero') corpo = (
    <form className="campos" onSubmit={e => { e.preventDefault(); void salvarPesoInicial(); }}>
      <label className="campo"><span>Peso de hoje</span><div className="entrada grande-e"><input autoFocus inputMode="decimal" value={peso} onChange={e => setPeso(e.target.value)} placeholder="82,4" /><em>kg</em></div></label>
      <div className="acoes-l"><button type="button" className="btn fantasma" onClick={() => setPasso('inicio')}>Voltar</button><button className="btn pri" disabled={!lerNumero(peso)}>Continuar</button></div>
    </form>
  );
  else if (passo === 'perfil') corpo = (
    <div className="campos">
      <div className="campo">
        <span>Como a Natty te chama</span>
        <div className="pilulas">{TRATAMENTOS.map(x => <button key={x} className={x === trat ? 'on' : ''} onClick={() => setTrat(x)}>{x}</button>)}</div>
        <div className="entrada"><input value={trat} onChange={e => setTrat(e.target.value.slice(0, 24))} placeholder="ou escreva outro" /></div>
      </div>
      <div className="linha-2">
        <label className="campo"><span>Sexo <i>(opcional)</i></span>
          <select value={sexo ?? ''} onChange={e => setSexo((e.target.value || undefined) as Sexo | undefined)}><option value="">Prefiro não dizer</option><option value="feminino">Feminino</option><option value="masculino">Masculino</option><option value="outro">Outro</option></select></label>
        <label className="campo"><span>Altura <i>(opcional)</i></span><div className="entrada"><input inputMode="numeric" value={altura} onChange={e => setAltura(e.target.value)} placeholder="175" /><em>cm</em></div></label>
      </div>
      <div className="acoes-l"><button className="btn pri" onClick={() => setPasso('metas')}>Continuar</button></div>
    </div>
  );
  else if (passo === 'ia') corpo = (
    <div className="opcoes">
      <button className="opcao" disabled={ia.ligando} onClick={async () => { await ligarIa(); await concluir(pularMetas); }}>
        <span className="opcao-i">✦</span><b>{ia.ligando ? 'Ligando…' : 'Ligar a IA'}</b><span>Recomendado. Dá para desligar em Ajustes.</span>
      </button>
      <button className="opcao fraca" onClick={() => void concluir(pularMetas)}><span className="opcao-i">◌</span><b>Agora não</b><span>Uso só as frases simples</span></button>
    </div>
  );
  else corpo = (
    <div>
      <CamposMetas v={metas} set={setMetas} sexo={sexo} alturaCm={lerNumero(altura) ?? undefined} />
      <div className="acoes-l">
        <button className="btn fantasma" onClick={() => { if (emTauri()) { setPularMetas(true); setPasso('ia'); } else void concluir(true); }}>Definir depois</button>
        <button className="btn pri" disabled={!metasValidas(metas, { pesoAtual: resumo.mediaAtual, alturaCm: lerNumero(altura) ?? undefined, sexo }) || !metas.metaPeso} onClick={() => { if (emTauri()) setPasso('ia'); else void concluir(); }}>Pronto</button>
      </div>
    </div>
  );

  const passos: Passo[] = ['inicio', passo === 'zero' ? 'zero' : 'importar', 'perfil', 'metas', ...(emTauri() ? ['ia' as Passo] : [])];
  return (
    <div className="boas">
      <div className="boas-arte"><div className="halo" /><img src="/natty-fit.webp" alt="Natty" /></div>
      <div className="boas-c">
        <div className="logo grande-logo">Natty <span>Fit</span></div>
        <div className="pontos">{passos.map((p, i) => <i key={i} className={passos.indexOf(passo) >= i ? 'on' : ''} />)}</div>
        <div className="balao estatico"><div className="quem">Natty</div><Texto t={fala[passo]} /></div>
        {corpo}
        <p className="rodape">Seus dados ficam só neste aparelho. A Natty acompanha números; ela não substitui médico nem nutricionista.</p>
      </div>
    </div>
  );
}
