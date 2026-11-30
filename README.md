# Natty Fit

A Natty, robô assistente, cuidando do seu peso e das suas calorias. Você conversa com ela
("peso 82,4", "comi 650 kcal arroz e frango"), e o painel mostra a média de 7 dias, a projeção
até a meta, o gasto estimado e a sua constância.

> A Natty acompanha números. Ela não é médica nem nutricionista e não aceita metas extremas.

## Rodar

Requisitos: Node 22+ e pnpm 10.

```sh
pnpm install
pnpm dev        # abre em http://127.0.0.1:1420
pnpm test       # testes do núcleo
```

### Como app de desktop (Tauri)

Precisa de Rust (`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`) e, no Fedora,
`sudo dnf install webkit2gtk4.1-devel openssl-devel libappindicator-gtk3-devel librsvg2-devel`.

```sh
pnpm app          # abre a janela do app (modo dev)
pnpm app:build    # gera o instalador (.rpm, .deb, AppImage)
```

No primeiro uso, a Natty pergunta como você quer começar: **importar um CSV**, **começar do zero**
ou **explorar com dados fictícios**. Depois ela pergunta o tratamento e as metas.

### Formato do CSV

Uma linha por dia. As colunas são reconhecidas pelo nome (dá pra ajustar na tela de importação):

| Coluna   | Nomes aceitos             | Exemplo                  |
|----------|---------------------------|--------------------------|
| Data     | data, date, dia           | 2026-06-09 ou 09/06/2026 |
| Peso     | peso, weight, kg          | 82,4 ou 82.4             |
| Calorias | calorias, kcal, calories  | 1900 (do dia inteiro)    |
| Notas    | notas, nota, obs, notes   | texto livre              |

Separador `,` `;` ou tab. Colunas de média (`*_Avg7d`, `media`) são ignoradas: o app recalcula.

## Alimentos: de onde vêm as calorias

A Natty **nunca inventa calorias**. Quando você diz "almocei 4 colheres de arroz, 1 concha de feijão e um bife",
ela quebra a frase em itens e calcula com duas tabelas oficiais, mostrando a conta e a fonte:

- **TACO** — Tabela Brasileira de Composição de Alimentos, 4ª ed. rev. e ampl., NEPA/UNICAMP, 2011 (kcal por 100 g).
  *"É permitida a reprodução total ou parcial do material, desde que seja citada a fonte."*
- **IBGE** — Pesquisa de Orçamentos Familiares 2008-2009: Tabela de medidas referidas para os alimentos consumidos
  no Brasil, 2011 (gramas por colher, concha, unidade, lata…). Uso não comercial, com citação da fonte.

Se falta a quantidade, ela pergunta e sugere as medidas que o IBGE tem. Se a tabela só tem o alimento cru ou em pó,
ela avisa em vez de calcular errado. Se a busca não tem certeza do item, ela pergunta "é isso?".

Para regenerar a base a partir dos arquivos oficiais (em `data/fontes/`, fora do git): `node scripts/gerar-alimentos.mjs`.

## Cérebro (IA): agnóstico de modelo, via Benjamim

As regras entendem o básico sozinhas. Frases livres ("o rango de hoje foi um PF com arroz e bife") vão para um
**cérebro**: um agente do [Benjamim](https://github.com/Marcelao98/Benjamim) (Claude Code, Codex, OpenCode…).
O agente só traduz a frase em itens; as contas são do app. Há uma **fila de reserva**: se um agente estoura o limite
ou cai, a Natty passa para o próximo; se todos falharem, volta às regras e avisa. Ela nunca para.

1. Rode o Benjamim com um token fixo: `BENJAMIM_TOKEN=um-token-seu node packages/server/dist/cli.js dev` (na pasta dele).
2. Em **Ajustes → Cérebro (IA)**: ligue, cole o token, clique em *preparar* (cria `~/.natty-fit/cerebro` com a
   personalidade em `AGENTS.md`/`CLAUDE.md`), teste e ordene a fila.
3. A pasta do cérebro precisa estar em `server.allowedRoots` do `agents.json` do Benjamim.
4. No app de desktop instalado, a origem é `tauri://localhost`, e o Benjamim só aceita `localhost`/`127.0.0.1` por
   padrão. Para usar o cérebro no app instalado, adicione em `server.allowedOrigins` do Benjamim:
   `["http://localhost:*", "http://127.0.0.1:*", "tauri://localhost", "http://tauri.localhost"]`.
   No navegador e em `pnpm app`, funciona sem mudar nada.

## Estrutura

```
packages/core/   lógica pura em TypeScript, sem interface: cálculos, parser de frases,
                 falas da Natty, importação/exportação de CSV, metas seguras,
                 base de alimentos (TACO + IBGE), refeições, cérebro e cliente do Benjamim
apps/natty-fit/  app em React + Vite (vira app de desktop/celular com Tauri)
arte/            arte da Natty
data/            seus dados (fora do git)
mockups/         esboços visuais que guiaram o app
```

Qualquer canal (o app, o Benjamim, Discord, WhatsApp) usa o mesmo núcleo:
`conversar(texto, armazem)` devolve as falas da Natty e as ações. O `Armazem` é uma interface;
cada plataforma tem a sua (hoje: `localStorage`; no Tauri: SQLite).

## Privacidade

Os dados ficam só no aparelho. `data/`, `*.csv`, `*.db` e backups estão no `.gitignore`.
