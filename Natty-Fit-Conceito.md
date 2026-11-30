# Natty Fit — Conceito

> Status: ideia em definição (2026-11-30). Uso pessoal primeiro; abrir pro público só depois.

## Em uma linha

A Natty como assistente de emagrecimento: você conversa com ela, registra peso e calorias, e vê tudo num dashboard bonito.

## De onde vem

Hoje o criador já tem um **CSV com todo o histórico de peso e calorias**. O Natty Fit nasce disso: pegar esse CSV, transformá-lo num app que dá pra alimentar conversando e que mostra a evolução de um jeito fácil de ver.

## O que é o produto (3 pilares)

1. **Conversar.** Você diz "peso 82,4" ou "comi 650 kcal de arroz e frango" e a Natty registra, responde em personagem e comenta.
2. **Registrar.** Peso e calorias por dia, com notas opcionais. Importa o CSV existente.
3. **Ver.** Dashboard com a tendência do peso, as calorias do dia e da semana, a meta e a sequência de dias registrados.

## Quem é a Natty aqui

A mesma Natty de sempre: uma robô anime achada no lixo, educada, gentil, que não entende muito do mundo humano mas está sempre tentando ajudar. No Natty Fit ela está aprendendo educação física e nutrição básica. Ela **não é uma chata**: tem personalidade, toma iniciativa, e fala pouco e certo. Detalhes em `Natty-Fit-Personalidade.md`.

## Arte

- `arte/Natty-cabelo-de-nuvem.png`: visual atual da Natty (cabelo fofo em degradê pastel).
- `arte/Natty-Fit-previa-recortada-do-print.png`: versão fitness (camiseta e bermuda de academia, toalha, tablet holográfico, fundo preto). É um recorte de um print, então tem resolução baixa; o original em resolução cheia deve ser baixado direto do Gemini.
- Paleta: preto `#010206`, dourado `#F2D58F`, ciano `#9FDCF5`, lilás `#C9BDF2` (a mesma do carrossel).

## Escopo da versão 1 (uso pessoal)

Dentro:
- Importar o CSV de peso e calorias.
- Registrar peso e calorias por texto (chat do dashboard e Discord).
- Dashboard local com gráficos e cards.
- Falas da Natty escritas à mão (regras e frases), sem LLM.

Fora (por enquanto):
- App de celular nativo, WhatsApp, base completa de alimentos, foto de comida, vários usuários, LLM.

## Marcos

| # | Marco | Resultado |
|---|-------|-----------|
| M0 | Importar CSV + dashboard estático | Os dados antigos aparecem em gráficos |
| M1 | Registro por texto | "peso 82,4" e "comi 650" gravam no banco |
| M2 | Personalidade | A Natty responde em personagem, com variações |
| M3 | Metas e projeção | Meta de peso, ritmo semanal, previsão |
| M4 | Conexão com o Benjamin (conector de agentes, já no repositório) | Outros agentes conseguem ler e registrar |
| M5 | Zap | Mesma lógica, outro canal |
| M6 | Abrir pro público | Só depois de cumprir os requisitos abaixo |

## Regras fixas do produto

São poucas e valem sempre, com qualquer nível de deboche:

- A Natty **não humilha o corpo nem a comida** de ninguém. Ela pode cobrar constância ("sumiu três dias").
- O app **não aceita metas extremas** (piso de calorias e limite de perda por semana, definidos com apoio de um profissional de nutrição).
- A Natty **não age como médica**: acompanha e motiva, não diagnostica nem trata.

Requisitos extras antes do M6: só maiores de 18, modo de cuidado quando a pessoa falar em passar fome ou culpa ao comer, licença da arte separada da do código, e regras de fanart no servidor.

## Pontos a confirmar

- Colunas, unidades e formato de data do CSV.
- Meta de peso e ritmo desejado.
- Onde o dashboard roda (só no notebook, ou também na nuvem depois).
