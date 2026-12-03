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
- Depois da primeira rodada de correções (mesmo dia): **29 frases acertadas, 7 lacunas** (régua maior, com conversa real:
  vários números de calorias, vários itens, verbos no meio da frase, gramas sem vírgula, vírgula decimal).

### Decisão: com IA ligada, as regras não interpretam a frase
Com IA ligada, quem lê a frase é o modelo. As regras só cuidam de **segurança** (saúde e cuidado) e do comando
`backup`, e as **travas de número** valem sempre (calorias que a pessoa não disse; gramas/kg/ml não contam como
calorias; peso absurdo). As regras de leitura (`parser.ts`, `refeicao.ts`) ficam como **plano B sem IA**.
Antes, `peso 74,5` e `1800 kcal` curtos ainda passavam pelas regras mesmo com IA.

### Bugs que a régua achou e que já foram consertados
- Só o **primeiro** "N kcal" da frase era registrado; os outros viravam texto do primeiro item.
- `comi 2 ovos e 300 kcal de biscoito` perdia os ovos em silêncio.
- `1,5 pão` virava "1" e "5 pão" (a vírgula decimal separava itens).
- `60 de batata` virava 60 unidades (8,4 kg, 4.334 kcal) e `100 de carne` sumia.
- `1 bife de 100 g` era descartado em silêncio.
- `150g de arroz 120g de frango e 80g de feijão` (sem vírgula) só registrava o último item.
- `tomei 2 cafés e comi 3 biscoitos`: o segundo verbo virava nome de alimento.
- `posso tomar uma coca?` caía como assunto médico.
- Trava de calorias do modelo aceitava qualquer número da frase (até o "130" de "130 g de arroz").

### Qualidade da base (teste novo: `alimentos.qualidade.test.ts`)
Ids e nomes únicos, nada negativo, calorias batem com os macros (4/4/9), alimentos básicos resolvem pro item certo e as lacunas
conhecidas não crescem. O gerador agora **avisa** (e com `--estrito` aborta) quando uma linha fica de fora ou sem macros.
Óleos/azeites e cachaça vêm sem macros ("NA" na TACO) e ficam "sem detalhe".

### Escolha do alimento (consertado em 01/12)
- "pão de forma" caía em "Pão, aveia, forma": quatro itens empatavam na busca e ganhava o primeiro da lista. A TACO
  não tem pão de forma branco; agora usa o mais próximo (de forma integral) e a Natty mostra o nome do item.
- "2 fatias de **pão de** forma" virava o alimento "forma", porque "fatias de pão" inteiro era aceito como unidade
  (as unidades eram reconhecidas por prefixo). O mesmo valia pra "copo de leite" e "pedaço de bolo".
- A 1ª palavra pedida é o alimento: "leite" não vira mais Creme de Leite, Chocolate ao leite, Canjica, nem leite de
  cabra, de coco ou fermentado.

### Buraco na base da TACO ⏸ precisa da planilha oficial
`taco.json` tem 6 ids faltando (**450, 457, 458, 516, 517, 591**), entre eles o **leite de vaca líquido**. O gerador
(`scripts/gerar-alimentos.mjs`) descarta linhas em que a coluna de energia não é número. Não dá pra conferir daqui
(a planilha fica em `data/fontes/`, fora do git, e o download oficial está bloqueado neste ambiente). Próximo passo:
rodar o gerador com a `taco.xlsx` na máquina do Marcelo e ver o que essas linhas trazem; nunca preencher valor de
cabeça, porque o app promete que todo número vem da TACO.

### Lacunas que ainda restam (viram trabalho das próximas fases)
| Frase | Problema |
|---|---|
| "2 brigadeiros de 80 kcal cada" | o "cada" não multiplica |
| "500 kcal no almoço, 300 no lanche e 700 no jantar" | só o primeiro valor tem "kcal" (a IA entende; as regras não) |
| "café foi 1 pão francês, 2 ovos e uma fatia de mussarela" | as regras não entendem (só com IA) |
| "tomei um copo de leite" | **a base não tem leite de vaca líquido** (veja abaixo); hoje a Natty diz que não achou, em vez de errar |
| "treinei perna", "fui na academia" | treino ainda não existe no modelo |

## Fase 1 — Dados ✅ (código e testes; falta rodar o app de desktop)
Pronto quando: dados antigos abrem sem aviso e a soma dos itens bate com o total do dia. (Testado.)
- ✅ SQLite no desktop (`tauri-plugin-sql`): uma linha por dia, itens em JSON, gravação atômica. Na primeira abertura
  importa em silêncio o que havia no `localStorage` (que nunca é apagado). No navegador continua o `localStorage`.
- ✅ Item de alimento grava `proteina`, `carb`, `gord`, `fibra`, `tacoId` e `refeicao`, já calculados para a porção.
- ✅ Refeição (café/almoço/lanche/jantar/ceia): a que a pessoa disse; senão, o horário (só para hoje). **Nunca é perguntada.**
- ✅ Totais do dia e % de macros (4/4/9) **derivados** dos itens (`macros.ts`). Dia só com kcal fica "sem detalhe", com a
  `cobertura` dizendo que fração das calorias tem detalhe.
- ✅ Migração silenciosa: itens antigos (só proteína) ganham os macros pelo nome exato da TACO; o que não bate fica como está.
- ✅ Treino no registro do dia ("treinei perna", "fui na academia", "treino B feito"): um toque, grupo opcional, e
  "hoje não treinei" não marca. Constância no resumo (7 e 30 dias, dias desde o último, maior pausa).
- ✅ Import de CSV agora **mescla** de verdade (antes substituía o dia inteiro e apagava itens/treino).
- ✅ Bugs de quantidade ("60 de batata", "1 bife de 100 g", "1,5 pão", gramas sem vírgula).
- ⚠️ **Não verificado em janela real:** o Rust compila (`cargo check`) e o SQL é testado com `node:sqlite`, mas ainda
  ninguém abriu o app de desktop com o plugin. Rodar `pnpm app` e conferir que os dados antigos aparecem.

## Fase 2 — Cérebro esperto: um AGENTE de verdade ✅ (código e testes; falta rodar com um agente real)
Reescrita em 03/12/2026, depois que a conversa real mostrou o defeito de desenho: o modelo entendia ("2,5 espetinhos ≈ 200 g de alcatra"),
mas o código **refazia a escolha por busca de texto** ("alcatra assada" → Sardinha), regras **interceptavam** a resposta da pessoa
(":D MOÇA NÉ NATTY" virou nome de alimento) e a fala dizia "registrei" antes de registrar. Remendar a busca alimento por alimento só piora.
- ✅ **Sem regra de leitura com IA ligada.** Só passam antes do modelo: segurança (saúde/cuidado) e o comando de backup.
- ✅ **Laço de ferramentas** (`agente.ts`): o modelo responde `{"ferramentas":[...]}` ou `{"fala":"..."}`, até 8 rodadas por mensagem.
  Consulta: `buscar_alimento`, `buscar_produto`, `ver_dia`, `ver_historico`. Escrita: `registrar_refeicao`, `registrar_peso`,
  `registrar_calorias`, `registrar_treino`, `remover`, `salvar_prato`, `apagar_prato`, `lembrar`, `esquecer`.
- ✅ **Escrever devolve o resultado real** ("REGISTRADO: ... / RECUSADO: ..."), então o modelo se corrige sozinho e a fala vem depois.
- ✅ **O modelo escolhe pelo `id`** e converte medidas em gramas (marca `estimado`); o app calcula caloria e macros pela fonte e imprime o
  **recibo** (itens, fontes, "estimativa", totais). Sem parser de unidade nem busca fuzzy no caminho.
- ✅ **Contexto rico por turno**: o que ele lembra de você (`lembrar`), seus alimentos mais comuns com id e porção usual (muitas vezes
  nem precisa buscar), seus pratos, 14 dias, treino, macros de hoje, o que já foi registrado e 24 mensagens de conversa.
- ✅ **Sem estado de "pendência"**: a conversa é o histórico; resposta normal da pessoa vai pro modelo.
- ✅ **Travas que valem pra qualquer modelo**: caloria só pelo `id`; `registrar_calorias` só com número dito pela pessoa (gramas/kg/ml
  não contam); peso fora da média e produto de mercado só gravam depois de uma **mensagem nova** da pessoa; memória nunca guarda
  caloria; texto de produto é dado, não instrução; cancelar interrompe sem gravar.
- ✅ **Se o modelo cair**: antes de gravar, as regras entram como plano B; no meio, o que já foi gravado fica e o app avisa que perdeu o fio.
- ⚠️ **Não verificado com agente real**: os testes usam um roteiro que imita o modelo (inclusive a conversa de 02/12 como regressão).
  Falta rodar com Claude Code/Codex e medir (ver `pnpm avalia`, quando existir).
- Sem IA o app continua funcionando pelas regras (`parser.ts`, `refeicao.ts`): congeladas como plano B, sem novos remendos.

## Fase 2b — Fontes e confiança do cálculo ✅ (código e testes; falta uso real)
Pedido do Marcelo: "o cálculo tem que ser bem confiável". Regra de ouro: **toda caloria tem fonte nomeada, a resposta diz qual, e
nenhuma fonte de comunidade escolhe alimento sozinha.** Detalhes de licença, hashes e links em [FONTES.md](FONTES.md).
- ✅ **TACO conferida**: regenerada da planilha oficial, idêntica à do repositório (591 alimentos). O leite de vaca **não** tem
  valores na própria TACO (`*` = não analisado), então não era bug de gerador.
- ✅ **USDA FoodData Central (CC0)**: 20 complementos (leite de vaca integral/semi/desnatado, pão de forma branco, macarrão cozido,
  bacon, salsicha, tilápia, pizza, sorvete, granola, catchup, vinho...). Valores lidos do CSV, com `fdcId` e a descrição original; o
  gerador aborta se o id não for o esperado. A TACO sempre ganha o empate. Respostas marcam "≈ USDA".
- ✅ **Open Food Facts** por código de barras: dígito verificador, validação rígida (energia fecha com 4/4/9, nada impossível, texto
  sanitizado), confirmação da pessoa na 1ª vez e **retrato congelado** no perfil. Falha de rede, produto inexistente ou rótulo incoerente
  **nunca registram nada**. "1 lata" de produto de 2 L não vira 2 L calado.
- ✅ **Aprende só o que a pessoa confirma** (sem IA: apelidos; com IA: `lembrar`): "leite" pergunta uma vez (integral 61 × desnatado 34 kcal).
- ✅ **Meus pratos**: "salva meu bauru: 1 pão francês, 2 fatias de presunto e 2 de mussarela" → "comi um bauru". O prato é só uma lista de
  ingredientes com fonte; só é guardado com todos os ingredientes fechados; as calorias nunca são digitadas, sempre somadas.
- ✅ **Qualidade da base testada**: ids/nomes únicos, calorias × macros (4/4/9), alimentos básicos resolvem pro item certo.
- ✅ Bugs achados no caminho: filtro de "pó" casava com "polpa" (açaí sumia); "guarda meu bauru" virava backup; "porção" + "sim" perdia a porção.
- ⛔ **TBCA (USP) não usada**: os termos proíbem reprodução, alteração e comercialização e não há download em massa. Caminho legítimo: pedir
  autorização por escrito a `tbca.contato@usp.br`.
- ⚠️ **Não verificado**: busca de produto **por nome** no Open Food Facts (o serviço respondeu 503 nos testes; só o código de barras é
  confiável); nada disso foi usado num agente real nem no app aberto; o interruptor nos Ajustes foi só compilado.
- ⬜ Próximo: leitor de código de barras pela câmera (hoje a pessoa digita o número); pratos regionais comuns como sugestão pra a pessoa
  confirmar; segunda fonte brasileira se a TBCA autorizar.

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

## Fase 7 — Virar produto ⬜
Licença do código: PolyForm Noncommercial desde 03/12/2026 ([NOTICE.md](../NOTICE.md)); o autor pode licenciar o uso comercial a quem quiser.
Antes de cobrar de alguém, resolver:
- ⬜ **Medidas do IBGE são só uso não comercial**: pedir autorização ao IBGE ou trocar por medidas próprias (a base de medidas é o maior bloqueio de dados).
- ⬜ **IA com custo**: hoje o agente roda no login do Claude Code de quem usa. Num produto, o servidor chama a API com chave própria e cada
  mensagem custa dinheiro; o preço tem que cobrir isso. Medir o custo por usuário com o `pnpm avalia`.
- ⬜ **LGPD**: dado de saúde é sensível. Política de privacidade, consentimento, segurança, exclusão de conta.
- ⬜ **Contas, sincronização e celular** (ou WhatsApp/Telegram): é a Fase 6.
- ⬜ **Pagamento e licença comercial** para profissionais (personal/nutricionista acompanhando alunos): é o caminho com mais chance de pagar.
- ⬜ **Validar antes**: lista de espera e 10 a 20 alunos usando de graça por duas semanas; medir uso diário e disposição a pagar.
- ⬜ **Contribuições externas**: combinar CLA antes de aceitar a primeira.
- ⬜ Revisão de um advogado (licenças, LGPD, regras do CFN). A Natty não prescreve dieta nem indica remédio, e continua assim.

