# Fontes de dados de alimentos

Princípio: **todo número de caloria e macro vem de uma fonte nomeada, e a resposta da Natty diz qual.** Nada vem de
memória de modelo de IA. Cada alimento carrega a sua fonte; a base é gerada por script a partir dos arquivos oficiais.

| Fonte | O que é | Licença / uso | Situação |
|---|---|---|---|
| **TACO 4ª ed.** (NEPA/UNICAMP, 2011) | 591 alimentos brasileiros | Reprodução permitida com citação da fonte | ✅ base principal |
| **IBGE POF 2008-2009** | medidas caseiras (gramas por colher, fatia...) | Uso não comercial, citando a fonte | ✅ só para medidas |
| **USDA FoodData Central** (SR Legacy, 2018-04) | complementos que a TACO não tem | **Domínio público, CC0 1.0** (peço-lhes apenas citar o FDC) | ✅ 20 alimentos |
| **Open Food Facts** | produtos de mercado por código de barras | ODbL (base) e CC-BY-SA (conteúdo) | 🔄 consulta sob demanda, ver abaixo |
| **TBCA** (USP) | tabela brasileira, mais ampla que a TACO | **Proíbe reprodução, alteração e comercialização**; sem download em massa | ⛔ **não usada** |

## Como reproduzir

Os arquivos de origem ficam em `data/fontes/` (fora do git).

- **TACO**: `https://nepa.unicamp.br/wp-content/uploads/sites/27/2023/10/Taco-4a-Edicao.xlsx`
  → `data/fontes/taco.xlsx` · SHA-256 `a66b8ec528daeabc63bc2b015fc9bd8c6d76b941c2fc0ed93a4311d449302d14`.
  `node scripts/gerar-alimentos.mjs` (confirmado em 01/12/2026: gera exatamente o `taco.json` do repositório, 591 alimentos).
- **IBGE**: `data/fontes/medidas/tabelamedidas_bd.xls` (Tabela de medidas referidas, POF 2008-2009).
- **USDA SR Legacy**: `https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip`
  · SHA-256 `b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0`. Extraia `food.csv`, `food_nutrient.csv` e
  `nutrient.csv` em `data/fontes/usda/` e rode `node scripts/gerar-complementos.mjs`.

## TACO: o que ela NÃO tem (e por quê)

Seis alimentos da TACO original vêm **sem valores** na planilha (`*` = não analisado, `NA` = não se aplica):
450 iogurte sabor abacaxi, **457 leite de vaca desnatado UHT**, **458 leite de vaca integral**, 516 sal dietético,
517 sal grosso, 591 coco verde. Não é falha do gerador: a própria tabela não traz energia e macros para eles, e o
gerador (que agora avisa, e aborta com `--estrito`) corretamente não inventa. Por isso o leite de vaca vem da USDA.
Óleos/azeites (gordura 100 g; proteína e carbo "NA") e a cachaça ficam "sem detalhe" de macros.

## Complementos USDA

`scripts/gerar-complementos.mjs` lê os valores do CSV (nunca digitados à mão), guarda `fdcId`, a descrição original em
inglês e a versão, e **aborta se a descrição do `fdc_id` não for a esperada**. Os ids locais (1001+) nunca mudam.
São valores dos EUA: a resposta marca "≈ USDA" e a fonte, e eles podem diferir do produto brasileiro. A TACO sempre
ganha o empate quando existe o alimento nas duas.

## Open Food Facts

Dados de produtos feitos pela comunidade: a qualidade varia. Por isso: consulta sob demanda (não entra no repositório,
o que também evita a regra de compartilhamento igual da ODbL), só vale com calorias e macros completos e coerentes, e
a pessoa **sempre confirma** o produto antes de gravar. Ver "Como o Natty usa o Open Food Facts" no ROADMAP.

## TBCA

Os termos de uso (tbca.net.br, "Como Citar") dizem que não é permitida a reprodução total ou parcial, a alteração
nem a comercialização do material; e não há download em massa. Por isso **não é copiada nem raspada**. O caminho
legítimo é pedir autorização por escrito aos coordenadores (`tbca.contato@usp.br`).
