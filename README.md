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

## IA da Natty: agnóstica de modelo, via Benjamim

As regras entendem o básico sozinhas. Frases livres ("o rango de hoje foi um PF com arroz e bife") vão para a
**IA**: um agente de código que já esteja instalado no computador (Claude Code, Codex ou OpenCode), através do
[Benjamim](https://github.com/Marcelao98/Benjamim). O agente só traduz a frase em itens; as contas são do app.

**Para quem usa:** no app de desktop é um interruptor (nas boas-vindas ou em **Ajustes → IA da Natty**).
A Natty liga o Benjamim embutido sozinha, com configuração e token próprios, só na pasta `~/.natty-fit`,
e mostra quais agentes encontrou. Se um agente atinge o limite, ela passa para o próximo; se nenhum responder,
volta às regras e avisa. Requisitos: Node.js 22+ e pelo menos um agente instalado e logado.

Diagnóstico: `natty-fit --diagnostico-ia` mostra o que foi encontrado. Log em `~/.natty-fit/benjamim.log`.

**Para quem desenvolve:** `pnpm app:build` embute o servidor do Benjamim (`scripts/embutir-benjamim.mjs`) a partir da
última versão commitada de `../Benjamim` (ou do GitHub). No navegador (`pnpm dev`), use **Ajustes → Avançado** para
apontar para um Benjamim rodando à mão.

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
