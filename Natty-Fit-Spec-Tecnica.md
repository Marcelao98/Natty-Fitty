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

## Dados

`Registro` (um por dia): `data`, `peso?`, `kcal?` (total do dia), `nota?` (texto livre), `itens?`, `treino?`.
`ItemConsumido`: `nome`, `gramas`, `kcal`, `proteina?`, `carb?`, `gord?`, `fibra?` (g, já calculados para a porção e
gravados na hora), `medida?`, `fonte`, `tacoId?`, `refeicao?`.
`Treino`: `{ feito: true, grupo? }`. Só marcar o dia; detalhe é opcional.

- Totais do dia e macros são **derivados** dos itens (`macros.ts`: `totaisDoDia`). Dia com calorias sem itens é
  "sem detalhe" (`cobertura` < 1); nunca se inventa macro.
- % de macros: proteína ×4, carboidrato ×4, gordura ×9 (somam 100).
- Refeição: a que a pessoa disse; senão o horário (5–10 café, 10–15 almoço, 15–18 lanche, 18–22 jantar, 22–5 ceia); nunca é perguntada.
- Migração silenciosa (`migrar.ts`): itens antigos completam os macros pelo nome exato da TACO.
- Armazenamento: SQLite no desktop (`armazem-sql.ts`: tabela `registro` com itens em JSON, `perfil`, `meta` com a versão
  do esquema; migrações só acrescentam); `localStorage` no navegador. Backup em JSON (`Pacote`).

## Cérebro (IA): um agente com ferramentas

`Cerebro` recebe um texto e devolve um texto. `FilaDeCerebros` (`pensarCom`) tenta um por um (Claude Code, Codex, OpenCode via Benjamim),
põe quem falha de castigo e também descarta resposta que não segue o protocolo.

**Com IA ligada, nenhuma regra de leitura interpreta a frase.** Só passam antes do modelo a segurança (saúde/cuidado) e o `backup`.
O resto vai para `rodarAgente` (`agente.ts`): a cada rodada o modelo responde UM JSON, `{"ferramentas":[...]}` (o app executa na ordem e
devolve o resultado real) ou `{"fala":"..."}` (termina). Até 8 rodadas por mensagem.

- **Consulta**: `buscar_alimento`, `buscar_produto`, `ver_dia`, `ver_historico`.
- **Escrita**: `registrar_refeicao` (itens com `id`/`codigo`/`prato` + `gramas`, `estimado`), `registrar_peso`, `registrar_calorias`,
  `registrar_treino`, `remover`, `salvar_prato`, `apagar_prato`, `lembrar`, `esquecer`.
- **O código garante**, para qualquer modelo: caloria e macros só pelo id (nunca número escrito pelo modelo); `registrar_calorias` só com número
  dito pela pessoa; peso fora da média e produto de mercado exigem confirmação REAL (`Memoria.turno`/`confirmar`: uma mensagem nova da pessoa entre
  a pergunta e a confirmação); a memória não guarda caloria; resultados de ferramenta e nomes de produto são dados; o **recibo** é impresso pelo app.
- **Contexto por turno** (`montarPromptAgente`): memória do modelo (`Perfil.memoria`), alimentos mais comuns com id e porção usual, pratos,
  14 dias, treino, macros de hoje, lançamentos numerados, 24 mensagens e o resultado das ferramentas desta rodada.
- **Falhas**: sem resposta antes de gravar → as regras entram como plano B; depois de gravar → o que foi gravado fica e o app avisa.
- As regras (`parser.ts`, `refeicao.ts`, apelidos, pendência) são o plano B sem IA e estão congeladas.

## Fontes, confiança e pratos

- Catálogo: `ALIMENTOS` = TACO (591) + complementos USDA (ids 1001+). Cada item grava `fonte` (TACO/USDA/OFF/pessoa) e o id (ou o
  código de barras). A resposta lista só as fontes realmente usadas e marca "≈ USDA" / "rótulo (OFF)".
- Produtos de mercado (`openfoodfacts.ts`): validação rígida, confirmação da pessoa e retrato congelado em `Perfil.produtos`.
- Apelidos (`Perfil.apelidos`): só o que a pessoa confirmou ou corrigiu. "leite" sem tipo sempre pergunta na 1ª vez.
- Pratos (`pratos.ts`, `Perfil.pratos`): lista de ingredientes (id ou código + gramas); expandidos na hora de registrar; as calorias são
  sempre a soma dos ingredientes.
- Detalhes e licenças em [`docs/FONTES.md`](docs/FONTES.md).

## Métricas do painel

Média móvel de 7 dias (número principal), variação semanal, calorias do dia e das médias, gasto estimado
(ingestão menos variação de peso, ~7.700 kcal/kg), projeção até a meta, sequência de dias e aderência à meta.

## Testes

- `packages/core/src/*.test.ts`: núcleo (sem rede e sem dados reais).
- `packages/core/src/regua.test.ts`: **régua de frases** (o que a Natty acerta e as lacunas conhecidas).
- `dados.test.ts`, `armazem-sql.test.ts` (SQLite de verdade), `ferramentas.test.ts` (laço de consulta), `alimentos.qualidade.test.ts` (qualidade da base).
- CI em `.github/workflows/ci.yml`: typecheck, testes e build da web.

## Fontes de dados de alimentos

TACO 4ª ed. (NEPA/UNICAMP, 2011) e IBGE, POF 2008-2009 (medidas referidas). Detalhes no `README.md`.
