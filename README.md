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

## Estrutura

```
packages/core/   lógica pura em TypeScript, sem interface: cálculos, parser de frases,
                 falas da Natty, importação/exportação de CSV, metas seguras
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
