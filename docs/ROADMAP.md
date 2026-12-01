# Roadmap do Natty Fit

Filosofia: **o mínimo de atrito possível, e fácil de usar pra todo mundo.** A pessoa fala do jeito dela e o app se vira.
Tudo que é novo no modelo de dados é preenchido pelo app, nunca por campo extra pra pessoa preencher.

Regras de trabalho: uma fase por vez, medir antes e depois (a régua em `packages/core/src/regua.test.ts`),
agente de IA é **opcional** (o app tem que continuar útil sem ele).

Legenda: ✅ feito · 🔄 em andamento · ⬜ a fazer

## Fase 0 — Base ✅
- ✅ CI no GitHub Actions: typecheck, testes e build da web (`.github/workflows/ci.yml`).
- ✅ Régua de frases (`regua.test.ts`): `CASOS` o que já acerta, `LACUNAS` o que ainda erra (rodam com `it.fails` e
  avisam quando passarem).
- ✅ Especificação técnica atualizada (`Natty-Fit-Spec-Tecnica.md`).
- Ponto de partida medido em 01/12/2026, só com as regras (sem IA): **9 frases acertadas, 6 lacunas conhecidas**.

### Lacunas que a régua achou (viram trabalho das próximas fases)
| Frase | Problema |
|---|---|
| "130 g de arroz, 100 de carne e 60 de batata" | "60 de batata" vira 60 unidades (8,4 kg, 4.334 kcal) e a carne some |
| "café foi 1 pão francês, 2 ovos e uma fatia de mussarela" | as regras não entendem (só com IA) |
| "tomei um copo de leite" | "leite" é adivinhado como leite de **cabra** |
| "2 fatias de pão de forma" | "pão de forma" vira "Pão, aveia, forma" |
| "treinei perna", "fui na academia" | treino ainda não existe no modelo |

## Fase 1 — Dados ⬜
Pronto quando: dados antigos abrem sem aviso e a soma dos itens bate com o total do dia.
- ⬜ SQLite no Tauri no lugar do `localStorage` (migração silenciosa; backup mantido).
- ⬜ Item de alimento ganha `carb`, `gord`, `fibra` (a TACO já tem) e `refeicao` (café/almoço/jantar/lanche),
  deduzida do que a pessoa disse ou do horário, **sem perguntar**.
- ⬜ Valores gravados no item (não recalcular da TACO depois). Totais do dia são derivados da soma dos itens.
- ⬜ Dia só com kcal ("1800 kcal") continua válido: aparece como "sem detalhe", sem aviso.
- ⬜ Treino no registro do dia: `treinei perna` marca o dia. Zero detalhe obrigatório.
- ⬜ Consertar os bugs de quantidade ("60 de batata") achados pela régua.

## Fase 2 — Cérebro esperto ⬜
Pronto quando: a régua com IA sobe de acerto e a Natty pergunta menos à toa.
- ⬜ Tirar do prompt o que "emburrece" o modelo (proibição de ferramentas, JSON obrigatório, limite de 5 frases).
- ⬜ Ferramentas no lugar do JSON: `buscar_alimento`, `ver_dia`, `ver_historico`, `registrar_refeicao`,
  `registrar_peso`, `registrar_treino`, `remover`. O código continua calculando pela TACO e gravando.
- ⬜ Verificar no repositório do Benjamim se ele repassa ferramentas MCP; se não, o app expõe um endpoint local.
- ⬜ Só as ferramentas da Natty liberadas pro agente (nada de shell nem arquivos).
- ⬜ `AGENTS.md` enxuto: personalidade e segurança. Mais contexto (histórico maior, mais dias).
- ⬜ Sem IA a Natty continua funcionando pelas regras (plano B).

## Fase 3 — O que a pessoa vê ⬜
Pronto quando: treino e macros aparecem sem a pessoa digitar nada além do que já digita.
- ⬜ Constância de treino (dia sim, dia não) ao lado da constância de registro.
- ⬜ Card de macros: % de proteína, carbo e gordura por dia/semana/refeição. Opcional, fora do painel padrão.
- ⬜ Natty cruza dados ("semana com treino em dia e peso estável") e puxa conversa quando o dia passa em branco.

## Fase 4 — Fácil pra todo mundo ⬜
Pronto quando: uma pessoa nova registra a primeira refeição em menos de um minuto, sem agente instalado.
- ⬜ Primeiro uso mais curto, com padrões bons.
- ⬜ Rotina de treino (A/B/C) com "treino A feito"; detalhe de série/carga opcional.
- ⬜ Ler a ficha do instrutor por foto.
- ⬜ Modo sem IA tão bom quanto o de hoje.

## Fase 5 — Distribuição ⬜
- ⬜ Instaladores testados (Linux e Windows) e atualização do app.

## Fase 6 — Em qualquer lugar (celular e WhatsApp) ⬜
Pronto quando: a mesma conta e o mesmo banco funcionam no computador, no celular e numa conversa de mensagens.

O núcleo já é independente de canal (`conversar(texto, armazem)`), então o trabalho é dar **uma casa única pros
dados** e plugar canais nela.

1. ⬜ **Servidor da Natty**: um processo pequeno e sempre ligado com o SQLite, o núcleo e o cérebro. Pode ser o
   computador de casa com Tailscale (privado, grátis, dados ficam com você) ou uma VPS barata.
2. ⬜ **`ArmazemRemoto`**: uma implementação nova da interface `Armazem` que fala com o servidor. O app (desktop,
   celular ou PWA) vira só interface.
3. ⬜ **Primeiro canal de mensagens: Telegram** (oficial, grátis, simples) pra validar a arquitetura.
4. ⬜ **WhatsApp**: pela API oficial (WhatsApp Business Cloud, da Meta: número comercial, verificação, regras de
   janela de 24 h). Opções não oficiais (Baileys, whatsapp-web.js) são fáceis, mas violam os termos e podem banir o
   número; se usar, só com número secundário.
5. ⬜ Autenticação por token, HTTPS/Tailscale e backup do servidor (é dado de saúde).
6. ⬜ Decidir de onde roda a IA: o Benjamim usa o agente instalado e logado na máquina onde o servidor roda;
   num servidor remoto, avaliar chave de API em vez de login de agente.

Depende da Fase 1 (SQLite): sem banco de verdade não há o que servir.
