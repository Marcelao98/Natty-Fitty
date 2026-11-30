# Natty Fit — Especificação técnica e briefing pro Claude Code local

> Este documento é o ponto de partida pra implementar. Nada aqui foi construído ainda.

## Princípios (do CLAUDE.md da Natty)

- Módulo novo em `modules/fit/`, com **`service.py`** (lógica pura, sem discord.py) e **`cog.py`** (só traduz comando em chamada de service).
- Módulos não importam outros módulos.
- Só `storage.py` fala SQL.
- Testes com `unittest`, sem rede e sem dados reais.
- Dados pessoais nunca vão pro git.

## Estrutura proposta

```
modules/fit/
├── storage.py     # SQLite próprio: data/fit.db
├── service.py     # registrar_peso, registrar_calorias, resumo, tendencia, metas
├── importer.py    # importa o CSV (idempotente)
├── parser.py      # texto livre -> intenção ("peso 82,4", "comi 650 kcal")
├── falas.py       # frases da Natty (ver Natty-Fit-Personalidade.md)
├── cog.py         # comandos e on_message do Discord
├── web/           # dashboard (API + front)
├── test_*.py
└── README.md
```

Banco **separado** do NAT-CORE (`data/fit.db`): dado de saúde fica à parte dos dados da guilda. Já fica fora do git, pois `data/*.db` está no `.gitignore`. Incluir também o CSV de origem e os backups.

## Dados

Tabelas (rascunho):

- `peso(id, data UNIQUE, kg, nota, criado_em)`
- `calorias(id, data, kcal, descricao, criado_em)` — várias linhas por dia; o dia é a soma
- `metas(id, tipo, valor, desde)` — ex.: peso alvo, kcal diárias
- `perfil(id, tratamento, ...)` — "mestre" por padrão

### Importação do CSV

As colunas reais ainda não foram vistas. Suposição de partida: uma coluna de data, uma de peso (kg) e uma de calorias (kcal). O importador deve:
- aceitar vírgula decimal e datas `dd/mm/aaaa` ou `aaaa-mm-dd`;
- mapear colunas por configuração, não por posição;
- ser **idempotente** (rodar duas vezes não duplica; peso é upsert por data);
- relatar linhas ignoradas, em vez de falhar em silêncio.

## Métricas do dashboard

- **Peso atual** e **média móvel de 7 dias** (a média é o número principal, o do dia é secundário).
- **Variação semanal** da média.
- **Calorias**: do dia, média de 7 e de 30 dias.
- **Gasto estimado**: ingestão média menos a variação de peso convertida em calorias (aprox. 7.700 kcal por kg), ajustando conforme os dados entram.
- **Projeção até a meta**, no ritmo atual.
- **Sequência de dias registrados** (streak).

## Dashboard

Recomendação: **FastAPI + front em HTML/JS com Chart.js** (ou uPlot), servido localmente. Dá o visual "bonito pra caramba" sem peso de framework. Alternativa rápida pra prototipar: Streamlit (mais simples, menos controle visual).

Não voltar a usar Google Sheets: ele foi aposentado do projeto em 2026-10-05. O CSV serve só pra importar e exportar.

Visual:
- Tema escuro com a paleta da Natty (preto, dourado, ciano, lilás).
- Cards no topo (peso, média 7d, meta, sequência), gráfico de peso com pontos e linha da média, barras de calorias com linha da meta.
- A arte da Natty ao lado, com um **chat** onde se digita "peso 82,4" ou "comi 650 kcal arroz e frango".
- Servir em `127.0.0.1`. Se um dia sair do notebook, exige autenticação.

## Chat e parser

Primeira versão **sem LLM**: regras e expressões regulares para "peso X", "comi X kcal ...", "hoje deu X", "resumo", "como estou". As respostas vêm de `falas.py`, escolhendo variações. Quando houver LLM, ele entra só como tradutor de intenção, chamando as mesmas funções do `service.py`.

Funções do service (a superfície que qualquer canal pode chamar):

```
registrar_peso(data, kg, nota=None)
registrar_calorias(data, kcal, descricao=None)
resumo(periodo)          # médias, variação, streak
tendencia()              # média móvel, ritmo semanal, projeção
definir_meta(tipo, valor)
```

## Conexão com o conector de agentes (Benjamin)

O criador quer ligar o Natty Fit a uma ferramenta dele que conecta vários agentes (chamada de Benjamin). Ela **já existe no repositório**, então o Claude Code local deve ler a documentação de lá antes de desenhar essa parte, e não assumir nada daqui. Como todas as funções estão no `service.py`, a conexão deve ser uma camada fina por cima, sem mexer na lógica.

## Ordem de implementação (briefing)

1. **M0.** `storage.py` + `importer.py` com testes (CSV de exemplo fictício) + dashboard só de leitura. *Pronto quando:* o CSV real aparece em gráficos corretos.
2. **M1.** `service.py` de registro + `parser.py` + chat do dashboard + comando no Discord. *Pronto quando:* "peso 82,4" grava e atualiza o gráfico.
3. **M2.** `falas.py` com variações e o tratamento configurável.
4. **M3.** Metas, projeção e gasto estimado.
5. **M4.** Camada de conexão com o conector de agentes (Benjamin), seguindo a documentação dele no repositório.

Ao final de cada etapa: `README.md` do módulo, entrada no `CHANGELOG.md`, módulo listado no `CLAUDE.md`.

## Perguntas pro criador antes de começar

1. Como é o CSV (colunas, unidade do peso, formato da data, calorias por dia ou por refeição)?
2. Qual é a meta de peso e em quanto tempo?
3. O dashboard roda só no notebook ou também na nuvem?
4. Quer outro tratamento além de "mestre"?
