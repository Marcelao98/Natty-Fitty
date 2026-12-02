import { useState } from 'react';
import { lerNumero, type Sexo } from '@natty-fit/core';
import { useDados } from '../estado.tsx';
import { lerArquivo } from '../plataforma.ts';
import { CamposMetas, converter, metasValidas, valoresIniciais } from '../componentes/CamposMetas.tsx';
import { ConfigCerebro } from '../componentes/ConfigCerebro.tsx';

export const TEMAS = [
  { id: 'natty', nome: 'Natty', desc: 'Preto, dourado, ciano e lilás', cores: ['#010206', '#F2D58F', '#9FDCF5', '#C9BDF2'] },
  { id: 'aurora', nome: 'Aurora', desc: 'Noite lilás', cores: ['#0b0716', '#C9BDF2', '#F5B8D9', '#9FDCF5'] },
  { id: 'oceano', nome: 'Oceano', desc: 'Azul profundo e ciano', cores: ['#020a14', '#9FDCF5', '#7FE0C8', '#F2D58F'] },
  { id: 'eclipse', nome: 'Eclipse', desc: 'Preto e ouro, sóbrio', cores: ['#000000', '#F2D58F', '#E8B86B', '#d9d4c7'] },
];

export function Ajustes() {
  const { perfil, resumo, salvarPerfil, backup, armazem, recarregar, aviso } = useDados();
  const [trat, setTrat] = useState(perfil.tratamento);
  const [sexo, setSexo] = useState<Sexo | undefined>(perfil.sexo);
  const [altura, setAltura] = useState(perfil.alturaCm ? String(perfil.alturaCm) : '');
  const [metas, setMetas] = useState(valoresIniciais(perfil));
  const alturaCm = lerNumero(altura) ?? undefined;
  const ok = metasValidas(metas, { pesoAtual: resumo.mediaAtual, alturaCm, sexo });

  async function restaurar() {
    const a = await lerArquivo('.json,application/json');
    if (!a) return;
    try {
      const p = JSON.parse(a.texto);
      if (!confirm(`Restaurar ${p.registros?.length ?? 0} dias deste backup? Os dados atuais serão substituídos.`)) return;
      await armazem.restaurar(p); await recarregar(); aviso('Backup restaurado.');
    } catch (e) { aviso((e as Error).message || 'Não consegui ler esse arquivo.'); }
  }

  return (
    <div className="pagina">
      <div className="pag-h"><div><h2>Ajustes</h2><div className="sub">Perfil, metas, aparência e seus dados</div></div></div>
      <div className="bento">
        <div className="holo c6">
          <h3>Perfil</h3>
          <div className="campos" style={{ marginTop: 14 }}>
            <label className="campo"><span>Como a Natty te chama</span><div className="entrada"><input value={trat} onChange={e => setTrat(e.target.value.slice(0, 24))} /></div></label>
            <div className="linha-2">
              <label className="campo"><span>Sexo</span><select value={sexo ?? ''} onChange={e => setSexo((e.target.value || undefined) as Sexo | undefined)}><option value="">Prefiro não dizer</option><option value="feminino">Feminino</option><option value="masculino">Masculino</option><option value="outro">Outro</option></select></label>
              <label className="campo"><span>Altura</span><div className="entrada"><input inputMode="numeric" value={altura} onChange={e => setAltura(e.target.value)} /><em>cm</em></div></label>
            </div>
          </div>
          <h3 style={{ marginTop: 22 }}>Metas</h3>
          <div style={{ marginTop: 14 }}><CamposMetas v={metas} set={setMetas} sexo={sexo} alturaCm={alturaCm} /></div>
          <div className="acoes-l"><button className="btn pri" disabled={!ok} onClick={async () => { await salvarPerfil({ tratamento: trat.trim() || 'mestre', sexo, alturaCm, ...converter(metas) }); aviso('Ajustes salvos.'); }}>Salvar</button></div>
        </div>

        <div className="c6 coluna">
          <ConfigCerebro />
          <div className="holo">
            <h3>Tema</h3><div className="sub">Muda o app inteiro, inclusive os gráficos</div>
            <div className="temas">
              {TEMAS.map(t => (
                <button key={t.id} className={'tema' + (perfil.tema === t.id ? ' on' : '')} onClick={() => void salvarPerfil({ tema: t.id })}>
                  <span className="tema-cores">{t.cores.map(c => <i key={c} style={{ background: c }} />)}</span>
                  <b>{t.nome}</b><span>{t.desc}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="holo">
            <h3>Produtos de mercado</h3><div className="sub">Código de barras → calorias do rótulo, pelo Open Food Facts</div>
            <label className="campo" style={{ marginTop: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
              <input type="checkbox" checked={perfil.openFoodFacts !== false} onChange={e => void salvarPerfil({ openFoodFacts: e.target.checked })} />
              <span>Consultar o Open Food Facts quando eu der um código de barras</span>
            </label>
            <p className="nota">Só consulta a internet quando você manda um código (ex.: "comi 30 g do 7891000100103"). São dados da comunidade: a Natty confere se os números fecham e sempre pergunta se o produto é esse antes de gravar. Depois de confirmado, os valores ficam guardados no seu aparelho.</p>
          </div>
          <div className="holo">
            <h3>Seus dados</h3><div className="sub">Ficam só neste aparelho. Faça backup de vez em quando.</div>
            <div className="lista-acoes">
              <button className="btn" onClick={() => void backup()}>◆ Salvar backup (.json)</button>
              <button className="btn" onClick={() => void restaurar()}>↺ Restaurar backup</button>
              {perfil.exemplo && <button className="btn" onClick={async () => { await armazem.limpar(); await salvarPerfil({ exemplo: false, configurado: false }); }}>Apagar dados de exemplo e começar</button>}
              <button className="btn perigo" onClick={async () => { if (confirm('Apagar TODOS os dados e o perfil? Isso não tem volta. Faça um backup antes.')) { await armazem.apagarTudo(); await recarregar(); } }}>Apagar tudo</button>
            </div>
          </div>
          <div className="holo">
            <h3>Sobre a Natty</h3>
            <p className="nota">A Natty acompanha números e motiva. Ela não é médica nem nutricionista e não aceita metas extremas: ritmo máximo de 1% do peso por semana e um piso de calorias por dia.</p>
            <p className="fontes">Calorias dos alimentos: <b>TACO</b> — Tabela Brasileira de Composição de Alimentos, 4ª ed. rev. e ampl., NEPA/UNICAMP, 2011.<br />Medidas caseiras: <b>IBGE</b> — Pesquisa de Orçamentos Familiares 2008-2009, Tabela de medidas referidas para os alimentos consumidos no Brasil, 2011.<br />Alimentos que a TACO não tem: <b>USDA FoodData Central</b> (SR Legacy, domínio público). Produtos de mercado: <b>Open Food Facts</b> (dados da comunidade, ODbL).</p>
          </div>
        </div>
      </div>
    </div>
  );
}
