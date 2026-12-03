<div align="center">

<img src="arte/natty-fit.webp" alt="Natty, a robô assistente do Natty Fit" width="360" />

# Natty Fit

**Converse com a Natty, e ela cuida do seu peso e das suas calorias.**

Você escreve do seu jeito, ela entende, calcula pela tabela oficial de alimentos e mostra a sua evolução.

![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-desktop-000000?logo=rust&logoColor=white)
![Dados locais](https://img.shields.io/badge/dados-só_no_seu_aparelho-F2D58F)
![Calorias](https://img.shields.io/badge/calorias-TACO_%2B_IBGE-9FDCF5)
![Licença PolyForm Noncommercial](https://img.shields.io/badge/licença-PolyForm_Noncommercial-C9BDF2)

</div>

---

```text
você   ▸ café foi 1 pão francês, 2 ovos e uma fatia de mussarela. almoço 130 g de arroz,
         100 de carne e 60 de batata, jantar igual o almoço, e 2 laranjas :D

natty  ▸ Registrado, mestre:
         • Pão, trigo, francês: 50 g (1 × unidade) = 150 kcal
         • Ovo, de galinha, inteiro, cozido: 90 g (2 × unidade) = 131 kcal
         • Queijo, mozarela: 20 g (1 × fatia) = 66 kcal
         Total: 347 kcal. Fonte: TACO 4ª ed. (NEPA/UNICAMP) · IBGE, POF 2008-2009
         …
         Hoje: 1.263 kcal de 2.000.
```

<p align="center">
  <img src="docs/prints/painel.webp" alt="Painel do Natty Fit: média de peso de 7 dias, caminho até a meta, data prevista e a Natty" width="100%" />
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/prints/chat.webp" alt="Chat com a Natty registrando uma refeição com a conta pela TACO" /></td>
    <td width="50%"><img src="docs/prints/graficos.webp" alt="Gráficos: evolução do peso com projeção, calorias de 30 dias, gasto estimado, constância e marcos" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Fale do seu jeito. A conta vem da TACO, com a fonte.</sub></td>
    <td align="center"><sub>Tendência, projeção até a meta, gasto estimado e constância.</sub></td>
  </tr>
</table>

<p align="center"><sub>Prints com os dados de exemplo do app (fictícios).</sub></p>

## ✦ O que ela faz

| | |
|---|---|
| 💬 **Conversa de verdade** | "peso 74,5", "almocei um PF", "jantar foi igual o almoço", "apaga aquele lançamento repetido". Ela lê a mensagem inteira, e uma mensagem pode ter várias refeições. |
| 🥗 **Calorias que não são inventadas** | Cada número vem da **TACO** (UNICAMP) e das medidas caseiras do **IBGE**, com a conta e a fonte na tela. A IA só traduz a frase em itens. |
| 🤔 **Pergunta quando não sabe** | Faltou a quantidade? Ela sugere as medidas ("4 colheres de sopa, 1 concha…"). Ficou em dúvida sobre o alimento? Ela pergunta "é isso?". |
| ✏️ **Corrige de verdade** | Ela vê o que já foi registrado no dia e consegue apagar o que estiver errado ou repetido. Também não diz "corrigi" sem ter corrigido. |
| 🏋️ **Treino sem atrito** | "treinei perna", "fui na academia": um toque e o dia fica marcado. Sem séries nem repetições obrigatórias; a Natty só olha a constância (dia sim, dia não conta). |
| 🥩 **Macros por refeição** | Cada item guarda proteína, carboidrato, gordura e fibra, e a refeição (dita por você ou deduzida do horário). Dia só com "1800 kcal" continua valendo, como "sem detalhe". |
| 🍱 **Meus pratos** | "salva meu bauru: 1 pão francês, 2 fatias de presunto e 2 de mussarela" e depois só "comi um bauru". As calorias são sempre a soma dos ingredientes, com a fonte de cada um. |
| 🏷️ **Produtos de mercado** | Dê o código de barras ("comi 30 g do 7891000100103"): a Natty consulta o Open Food Facts, confere se os números fecham e pergunta se é esse antes de gravar. |
| 📈 **Painel que explica** | Média de 7 dias, ritmo das últimas 4 semanas, projeção até a meta, gasto diário estimado, constância e um mapa dos dias registrados. |
| 🔒 **Seus dados são seus** | Tudo fica no seu aparelho. Exporta e importa CSV e backup quando quiser. |
| 🛟 **Segura** | Não aceita metas extremas, não age como médica e acolhe quando o assunto é culpa ou sofrimento (CVV 188). |

## ✦ A Natty

Uma robô anime que foi achada no lixo e aprende tudo junto com quem cuida dela. Agora ela está estudando
educação física e nutrição básica. É educada, um pouco literal, fala pouco e certo, e de vez em quando
tenta entender uma emoção humana. Personalidade completa em [`Natty-Fit-Personalidade.md`](Natty-Fit-Personalidade.md).

## ✦ Como a IA funciona

A Natty **não depende de um modelo específico**. Ela usa o agente de IA que você já tem instalado
(**Claude Code**, **Codex** ou **OpenCode**) através do [Benjamim](https://github.com/Marcelao98/Benjamim),
um gateway local de agentes que vem embutido no app.

```mermaid
flowchart LR
    V([você]) -->|mensagem| N[núcleo da Natty<br/><sub>packages/core</sub>]
    N -->|contexto + o que já foi<br/>registrado hoje| B[Benjamim<br/><sub>local, token próprio</sub>]
    B --> C1[Claude Code]
    B -.reserva.-> C2[Codex]
    B -.reserva.-> C3[OpenCode]
    C1 -->|JSON: fala + ações| N
    N -->|itens| T[(TACO + IBGE)]
    T -->|kcal e gramas| N
    N -->|valida e grava| A[(seus dados<br/><sub>no aparelho</sub>)]
    N -->|resposta com a conta e a fonte| V
```

O princípio: **o modelo entende e age; o código confere e calcula.**

- Com IA ligada **nenhuma regra interpreta a sua frase**. O modelo lê a conversa inteira (inclusive gírias, emojis, respostas a uma
  pergunta dela) e age por **ferramentas**: consulta (`buscar_alimento`, `ver_dia`...) e escreve (`registrar_refeicao`, `registrar_peso`,
  `registrar_treino`, `remover`, `salvar_prato`, `lembrar`...). Cada ferramenta devolve o **resultado real**, e só então ele fala:
  a Natty não diz que registrou o que não registrou, e conserta o próprio rumo sem te incomodar.
- Quem escolhe o alimento é o modelo, pelo **`id`** da tabela; converte "2 espetinhos e meio" em gramas (e diz que é estimativa).
  **A caloria nunca sai do modelo**: o app calcula pelo `id` e pelas gramas, com a fonte, e imprime o recibo.
- O app só exige o que dá confiança: o número de calorias tem que ter sido **dito por você**, peso absurdo e produto de mercado pedem
  **confirmação de verdade** (uma mensagem nova sua; o modelo não se auto-confirma), e saúde/cuidado têm resposta fixa antes do modelo.
- Se um agente falhar (limite de uso, sem login, offline), a fila passa para o próximo. Se nenhum responder, a Natty volta às **regras**
  (o plano B sem IA) e avisa.

Ligar a IA é um interruptor nas boas-vindas ou em **Ajustes → IA da Natty**. Você escolhe o agente e o
modelo direto no chat.

## ✦ Instalar e rodar

**Requisitos:** Node.js 22+, pnpm 10 e, para o app de desktop, Rust.
Para a IA, pelo menos um agente instalado e logado (`claude`, `codex` ou `opencode`).

```sh
pnpm install
pnpm dev          # versão web em http://127.0.0.1:1420
pnpm test         # testes do núcleo
```

### App de desktop (Tauri)

<details>
<summary>Dependências do sistema (Fedora)</summary>

```sh
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
sudo dnf install webkit2gtk4.1-devel openssl-devel libappindicator-gtk3-devel librsvg2-devel
```
</details>

```sh
pnpm app          # abre o app em modo dev
pnpm app:build    # gera os instaladores (.rpm, .deb, AppImage)
```

No primeiro uso, a Natty pergunta como você quer começar: **importar um CSV**, **começar do zero** ou
**explorar com dados de exemplo**. Depois ela pergunta como quer ser chamado e quais são as suas metas.

<details>
<summary><b>Diagnóstico da IA</b></summary>

```sh
natty-fit --diagnostico-ia   # mostra Node, agentes encontrados e se o Benjamim subiu
```

Log em `~/.natty-fit/benjamim.log`. O app usa só a pasta `~/.natty-fit` e uma porta local própria, e encerra
sozinho qualquer Benjamim que tenha sobrado de uma execução anterior.

`pnpm app:build` embute o servidor do Benjamim (`scripts/embutir-benjamim.mjs`) a partir da última versão
commitada de `../Benjamim` (ou do GitHub). Na versão web, use **Ajustes → Avançado** para apontar para um
Benjamim rodando à mão.
</details>

## ✦ Importar o seu histórico (CSV)

Uma linha por dia. As colunas são reconhecidas pelo nome, e dá para ajustar na tela de importação.

| Coluna   | Nomes aceitos            | Exemplo                  |
|----------|--------------------------|--------------------------|
| Data     | data, date, dia          | 2026-06-09 ou 09/06/2026 |
| Peso     | peso, weight, kg         | 82,4 ou 82.4             |
| Calorias | calorias, kcal, calories | 1900 (do dia inteiro)    |
| Notas    | notas, nota, obs, notes  | texto livre              |

O separador pode ser `,`, `;` ou tab. Colunas de média (`*_Avg7d`, `media`) são ignoradas, porque o app recalcula.

## ✦ Para onde vamos

O plano está em [`docs/ROADMAP.md`](docs/ROADMAP.md): treino sem atrito, macros por refeição, uma Natty mais esperta
(com ferramentas no lugar de JSON) e o app em qualquer lugar (celular e mensagens), tudo no mesmo banco.

## ✦ Estrutura

```text
packages/core/    o cérebro, em TypeScript puro e sem interface: cálculos, leitura de frases,
                  falas, metas seguras, CSV, base de alimentos (TACO + IBGE), refeições,
                  fila de IAs e cliente do Benjamim
apps/natty-fit/   app em React + Vite, que vira desktop com Tauri (Rust)
arte/             arte da Natty
mockups/          esboços visuais que guiaram o app
scripts/          geração da base de alimentos e do Benjamim embutido
```

Qualquer canal (o app, Discord, WhatsApp…) usa o mesmo núcleo: `conversar(texto, armazem)` devolve as
falas e as ações. O `Armazem` é uma interface, e cada plataforma tem a sua.

## ✦ Fontes dos dados de alimentos

- **TACO**: Tabela Brasileira de Composição de Alimentos, 4ª ed. rev. e ampl., NEPA/UNICAMP, 2011.
  *"É permitida a reprodução total ou parcial do material, desde que seja citada a fonte."*
- **USDA FoodData Central** (SR Legacy, domínio público CC0): só para o que a TACO não tem (leite de vaca, pão de forma branco, macarrão cozido…). A resposta marca "≈ USDA".
- **IBGE**: Pesquisa de Orçamentos Familiares 2008-2009, Tabela de medidas referidas para os alimentos
  consumidos no Brasil, 2011. Uso não comercial, com citação da fonte.

Para regenerar a base a partir dos arquivos oficiais (em `data/fontes/`, fora do git): `pnpm alimentos:gerar` e
`pnpm alimentos:complementos`. Fontes, licenças, hashes e o que NÃO usamos (TBCA) estão em [`docs/FONTES.md`](docs/FONTES.md).

## ✦ Privacidade

Os dados ficam só no seu aparelho. `data/`, `*.csv`, `*.db` e os backups estão no `.gitignore`.
A IA recebe só o contexto necessário para responder (números do dia e da semana) e roda pelo agente
que **você** instalou e logou.

## ✦ Licença

O código está sob a [PolyForm Noncommercial 1.0.0](LICENSE): você pode **ler, usar, modificar e compartilhar para fins não
comerciais** (uso pessoal, estudo, pesquisa, hobby, escolas, ONGs). **Uso comercial** (vender, cobrar, usar num serviço pago ou numa
empresa com fins lucrativos) precisa de uma licença à parte, dada pelo autor. Não é "código aberto" no sentido da OSI: é código com fonte
disponível. O resumo em português, o histórico (antes era MIT), os dados de terceiros e a regra da personagem estão em [`NOTICE.md`](NOTICE.md).

- **Dados de alimentos:** cada fonte tem a sua regra. As medidas do IBGE são só para uso não comercial (veja o `NOTICE.md`).
- **A Natty:** a personagem e a arte são do autor e não entram na licença do código.

---

<div align="center">

> A Natty acompanha números. **Ela não é médica nem nutricionista.**
> Para dieta, saúde ou qualquer dúvida clínica, procure um profissional.

<sub>Feito com carinho, e com uma robô que ainda está aprendendo o que é carinho. Ela está anotando.</sub>

</div>
