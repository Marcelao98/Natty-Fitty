import { useState } from 'react';
import { useDados } from './estado.tsx';
import { Hoje } from './telas/Hoje.tsx';
import { Dados } from './telas/Dados.tsx';
import { Ajustes } from './telas/Ajustes.tsx';
import { BoasVindas } from './telas/BoasVindas.tsx';
import { Chat } from './componentes/Chat.tsx';

type Aba = 'hoje' | 'dados' | 'ajustes';
const ABAS: [Aba, string][] = [['hoje', 'Hoje'], ['dados', 'Dados'], ['ajustes', 'Ajustes']];
const EM_BREVE = ['Treinos', 'Medidas'];

export function App() {
  const { perfil, backup, avisoAtual } = useDados();
  const [aba, setAba] = useState<Aba>('hoje');
  const [chat, setChat] = useState(false);
  const [pendente, setPendente] = useState<{ t: string; id: number } | null>(null);
  const falar = (t: string) => { setChat(true); setPendente({ t, id: Date.now() }); };

  return (
    <>
      <div className="estrelas" />
      {!perfil.configurado ? <BoasVindas /> : (
        <div className="wrap">
          <nav className="topo">
            <div className="logo">Natty <span>Fit</span></div>
            <div className="abas">
              {ABAS.map(([id, nome]) => <button key={id} className={aba === id ? 'on' : ''} onClick={() => setAba(id)}>{nome}</button>)}
              {EM_BREVE.map(n => <button key={n} className="em-breve" disabled title="em breve">{n}</button>)}
            </div>
            <div className="topo-d">
              {perfil.exemplo && <span className="selo">dados de exemplo</span>}
              <button className="ic" title="Salvar backup" onClick={() => void backup()}>◆</button>
              <button className="ic" title="Ajustes" onClick={() => setAba('ajustes')}>⚙</button>
            </div>
          </nav>
          {aba === 'hoje' && <Hoje falar={falar} />}
          {aba === 'dados' && <Dados />}
          {aba === 'ajustes' && <Ajustes />}
        </div>
      )}
      {perfil.configurado && (
        <div className="doca">
          <Chat aberto={chat} fechar={() => setChat(false)} pendente={pendente} />
          <button className={'fab' + (chat ? ' aberto' : '')} onClick={() => setChat(c => !c)} aria-label="Conversar com a Natty" />
        </div>
      )}
      <div className={'aviso' + (avisoAtual ? ' on' : '')}>{avisoAtual}</div>
    </>
  );
}
