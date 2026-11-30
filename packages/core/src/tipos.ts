/** Data no formato ISO `aaaa-mm-dd`, sempre no fuso local do usuário. */
export type DataISO = string;

/** Um dia de registro. Peso e calorias são opcionais: dá pra registrar só um dos dois. */
export interface Registro {
  data: DataISO;
  /** kg */
  peso?: number;
  /** kcal do dia inteiro (soma das refeições) */
  kcal?: number;
  nota?: string;
  /** peso estimado/assumido, e não medido na balança */
  pesoEstimado?: boolean;
  /** Alimentos que compõem as calorias do dia (quando vieram da base de alimentos). */
  itens?: ItemConsumido[];
}

export interface ItemConsumido {
  /** Nome na fonte (ex.: "Arroz, tipo 1, cozido") */
  nome: string;
  gramas: number;
  kcal: number;
  proteina?: number;
  /** Medida usada (ex.: "4 × colher de sopa") */
  medida?: string;
  fonte: 'TACO' | 'pessoa';
}

export type Sexo = 'feminino' | 'masculino' | 'outro';

export interface Perfil {
  /** Como a Natty chama a pessoa. Padrão: "mestre". */
  tratamento: string;
  alturaCm?: number;
  sexo?: Sexo;
  /** Peso-alvo em kg. */
  metaPeso?: number;
  /** Perda desejada em kg por semana (positivo). */
  ritmoSemanal?: number;
  /** Meta de calorias por dia. */
  metaKcal?: number;
  tema: string;
  /** Cérebro (LLM) via Benjamim. Sem isto, a Natty usa só as regras. */
  cerebro?: ConfigCerebro;
  /** Está usando dados fictícios de exemplo. */
  exemplo?: boolean;
  /** Concluiu o primeiro uso (boas-vindas). */
  configurado: boolean;
  criadoEm: string;
}

export interface ConfigCerebro {
  ativo: boolean;
  /** Endereço do Benjamim, ex.: http://127.0.0.1:7777 */
  url: string;
  token: string;
  /** Pasta de trabalho dos agentes (precisa estar em allowedRoots do Benjamim). */
  pasta: string;
  /** Ordem de tentativa dos agentes do Benjamim (ids). */
  fila: string[];
  /** Modelo escolhido por agente (id do agente → id do modelo). Sem escolha, o padrão do agente. */
  modelos?: Record<string, string>;
}

export const PERFIL_PADRAO: Perfil = {
  tratamento: 'mestre',
  tema: 'natty',
  configurado: false,
  criadoEm: '1970-01-01',
};

/**
 * Onde os dados moram. O app tem uma implementação por plataforma
 * (navegador, SQLite no Tauri, servidor...). A lógica só conhece esta interface.
 */
export interface Armazem {
  listar(): Promise<Registro[]>;
  /** Insere ou substitui o registro daquela data. */
  salvar(r: Registro): Promise<void>;
  salvarVarios(rs: Registro[]): Promise<void>;
  remover(data: DataISO): Promise<void>;
  limpar(): Promise<void>;
  lerPerfil(): Promise<Perfil>;
  salvarPerfil(p: Perfil): Promise<void>;
}
