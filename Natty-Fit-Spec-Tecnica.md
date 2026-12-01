# Natty Fit — Especificação técnica

> Atualizado em 01/12/2026. A primeira versão desta especificação descrevia um módulo em Python
> (FastAPI + Discord); ela continua no histórico do git. O que existe hoje é um app **Tauri 2 + React + TypeScript**
> com um núcleo independente de interface. O plano de evolução está em [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Princípios

- **Mínimo de atrito**: a pessoa fala do jeito dela; o app preenche o resto.
- **O modelo decide, o código executa.** Calorias e macros vêm sempre da TACO, calculadas pelo código. A IA nunca
  inventa número.
- **IA é opcional.** Sem agente instalado, as regras respondem.
- **Dados só no aparelho** (por enquanto). Dado pessoal nunca vai pro git.
- O núcleo (`packages/core`) é TypeScript puro: sem interface, sem rede, sem armazenamento próprio.

## Estrutura

```
packages/core/    núcleo: parser, falas, cálculos, metas, CSV, base de alimentos (TACO + IBGE),
                  refeições, cérebros (fila de IAs, cliente do Benjamim), natty.ts (conversar)
apps/natty-fit/   app React + Vite; vira desktop com Tauri (Rust)
scripts/          geração da base de alimentos e do Benjamim embutido
docs/             roadmap e prints
```

## Contrato central

```ts
conversar(texto: string, armazem: Armazem, opcoes?): Promise<Resposta>
```

Qualquer canal (app, mensagens, Discord) chama isso. `Armazem` é a interface de armazenamento
(`listar`, `salvar`, `remover`, `lerPerfil`, `salvarPerfil`...); cada plataforma tem a sua implementação.

## Dados (estado atual)

`Registro` (um por dia): `data`, `peso?`, `kcal?` (total do dia), `nota?` (texto livre), `itens?` (alimentos).
`ItemConsumido`: `nome`, `gramas`, `kcal`, `proteina?`, `medida?`, `fonte`.

Limitações conhecidas (tratadas na Fase 1 do roadmap):
- só a proteína é gravada (carboidrato, gordura e fibra são calculados e descartados);
- não há refeição (café/almoço/jantar) nem treino;
- a nota recebe um resumo em texto gerado pelo app, misturado com o que a pessoa escreve;
- persistência em `localStorage` (`natty-fit:v1`), sem banco.

## Dados (alvo da Fase 1)

- `ItemConsumido` ganha `carb`, `gord`, `fibra` (g) e `refeicao`; valores **gravados** no momento do registro.
- Totais do dia (kcal e macros) são **derivados** da soma dos itens; dia com kcal sem itens é "sem detalhe".
- `Registro.treino?: { feito: true; grupo?: string }`.
- Divisão de calorias por macro: proteína ×4, carboidrato ×4, gordura ×9.
- SQLite no Tauri, com migração silenciosa dos dados do `localStorage`.

## Cérebro (IA)

`Cerebro` recebe um texto e devolve um texto. `FilaDeCerebros` tenta um por um (Claude Code, Codex, OpenCode via
Benjamim) e põe quem falhou de castigo. Hoje o modelo responde um JSON `{ fala, acoes }` que o código valida e executa;
a Fase 2 troca isso por ferramentas (busca na TACO, ver dia, registrar...) mantendo o código como único que grava.

## Métricas do painel

Média móvel de 7 dias (número principal), variação semanal, calorias do dia e das médias, gasto estimado
(ingestão menos variação de peso, ~7.700 kcal/kg), projeção até a meta, sequência de dias e aderência à meta.

## Testes

- `packages/core/src/*.test.ts`: núcleo (sem rede e sem dados reais).
- `packages/core/src/regua.test.ts`: **régua de frases** (o que a Natty acerta e as lacunas conhecidas).
- CI em `.github/workflows/ci.yml`: typecheck, testes e build da web.

## Fontes de dados de alimentos

TACO 4ª ed. (NEPA/UNICAMP, 2011) e IBGE, POF 2008-2009 (medidas referidas). Detalhes no `README.md`.
