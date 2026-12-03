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
  /** Treinou neste dia? Só isso é obrigatório: o detalhe (grupo) é opcional. */
  treino?: Treino;
}

/** "Treinei perna": basta marcar o dia. Nada de séries e repetições obrigatórias. */
export interface Treino {
  feito: true;
  /** o que treinou, se a pessoa disse ("perna", "costas", "corrida"...) */
  grupo?: string;
}

/** Refeição do dia. Deduzida do que a pessoa disse ou do horário; nunca é perguntada. */
export type Refeicao = 'cafe' | 'almoco' | 'lanche' | 'jantar' | 'ceia';

export interface ItemConsumido {
  /** Nome na fonte (ex.: "Arroz, tipo 1, cozido") */
  nome: string;
  gramas: number;
  kcal: number;
  /** Macros em gramas, JÁ calculados para a porção (gravados na hora; não se recalcula da tabela depois). */
  proteina?: number;
  carb?: number;
  gord?: number;
  fibra?: number;
  /** Medida usada (ex.: "4 × colher de sopa") */
  medida?: string;
  /** de onde vem o número: TACO, USDA (complementos), ou a pessoa (calorias que ela mesma informou) */
  fonte: 'TACO' | 'USDA' | 'OFF' | 'pessoa';
  /** código de barras (só quando fonte = OFF) */
  codigoBarras?: string;
  /** se veio de um prato da pessoa ("bauru"), o nome dele */
  prato?: string;
  /** a quantidade é um chute honesto ("2 espetinhos e meio"), não uma pesagem */
  estimado?: true;
  /** id do alimento na base (TACO 1–599; complementos USDA 1001+). O nome do campo é antigo: vale para as duas. */
  tacoId?: number;
  refeicao?: Refeicao;
}

/**
 * Produto de mercado do Open Food Facts, já VALIDADO (ver openfoodfacts.ts). Valores por 100 g (ou por 100 ml, se `base` = 'ml').
 * Quando a pessoa confirma o produto, este retrato fica no perfil e nunca mais muda (o histórico não depende de edições do OFF).
 */
export interface ProdutoOff {
  codigo: string;
  nome: string;
  marca?: string;
  /** texto da embalagem, como no OFF ("395 g") */
  quantidade?: string;
  /** peso/volume da embalagem inteira, se deu para ler com segurança */
  embalagem?: number;
  /** porção do rótulo */
  porcao?: number;
  porcaoTexto?: string;
  base: 'g' | 'ml';
  kcal: number;
  prot: number | null;
  gord: number | null;
  carb: number | null;
  fibra: number | null;
  /** o que merece atenção (energia convertida de kJ, macros ausentes, aviso do próprio OFF...) */
  avisos: string[];
  consultadoEm: string;
}

/**
 * "Meus pratos": uma lista de ingredientes que a PESSOA definiu uma vez ("bauru" = pão + presunto + mussarela).
 * Guarda só QUAIS alimentos (id da base ou código de barras) e QUANTAS gramas; as calorias são sempre calculadas deles,
 * com a fonte de cada um. Nunca existe um número de calorias "do prato" digitado por alguém.
 */
export interface ItemPrato {
  /** como a pessoa chamou o ingrediente */
  alimento: string;
  gramas: number;
  /** id na base (TACO/USDA) */
  id?: number;
  /** produto de mercado confirmado (o retrato fica em Perfil.produtos) */
  codigo?: string;
}
export interface Prato { nome: string; itens: ItemPrato[]; criadoEm: string }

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
  /**
   * Apelidos que a PESSOA confirmou ("leite" → o desnatado): chave do pedido → id do alimento. Nunca vêm de um modelo.
   * Servem para a Natty não perguntar duas vezes a mesma coisa.
   */
  apelidos?: Record<string, number>;
  /**
   * O que a Natty (o modelo) lembra da pessoa, em frases curtas: "leite = desnatado", "espetinho de churrasco ~80 g".
   * Só vale o que a pessoa disse. Números de caloria NUNCA ficam aqui: caloria sempre sai da fonte, pelo id.
   */
  memoria?: string[];
  /** Pratos que a pessoa definiu (chave = nome normalizado). */
  pratos?: Record<string, Prato>;
  /** Produtos de mercado que a PESSOA confirmou (código de barras → retrato dos valores). */
  produtos?: Record<string, ProdutoOff>;
  /** Consultar o Open Food Facts (internet) quando a pessoa der um código de barras. Padrão: sim. */
  openFoodFacts?: boolean;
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
