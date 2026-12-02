// Gera os "complementos": alimentos que a TACO NÃO tem (ou tem sem valores) e que vêm da USDA FoodData Central.
//   data/fontes/usda/{food,food_nutrient,nutrient}.csv   ← FoodData_Central_sr_legacy_food_csv_2018-04.zip
//   Baixe em https://fdc.nal.usda.gov/download-datasets.html  (SR Legacy, CSV).  Gere com: pnpm alimentos:complementos
// Licença da USDA: domínio público, CC0 1.0 (https://fdc.nal.usda.gov): pode redistribuir; pedem que se cite o FoodData Central.
//
// Regras de confiança:
//  - os NÚMEROS saem do CSV, nunca digitados à mão;
//  - cada entrada diz o que ESPERA que o fdc_id seja (regex na descrição): se não bater, o script ABORTA;
//  - os ids locais (1001+) não colidem com os da TACO (1..599) e nunca mudam depois de publicados.
// Saída: packages/core/src/alimentos/dados/complementos.json
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = 'data/fontes/usda';
const OUT = 'packages/core/src/alimentos/dados/complementos.json';
const PUBLICADO = 'USDA SR Legacy, 2018-04';

/** id local · fdc_id · nome em português · categoria (as da TACO) · o que a descrição da USDA DEVE conter */
const MANIFESTO = [
  [1001, 171265, 'Leite, de vaca, integral, líquido', 'Leite e derivados', /^Milk, whole, 3\.25% milkfat/],
  [1002, 171267, 'Leite, de vaca, semidesnatado, líquido', 'Leite e derivados', /^Milk, reduced fat, fluid, 2% milkfat, with added vitamin A/],
  [1003, 171269, 'Leite, de vaca, desnatado, líquido', 'Leite e derivados', /^Milk, nonfat, fluid, with added vitamin A/],
  [1004, 174924, 'Pão, de forma, branco', 'Cereais e derivados', /^Bread, white, commercially prepared \(includes soft bread crumbs\)/],
  [1005, 174925, 'Pão, de forma, branco, torrado', 'Cereais e derivados', /^Bread, white, commercially prepared, toasted$/],
  [1006, 169737, 'Macarrão, trigo, cozido', 'Cereais e derivados', /^Pasta, cooked, enriched, without added salt/],
  [1007, 172796, 'Pão, de hambúrguer, simples', 'Cereais e derivados', /^Rolls, hamburger or hotdog, plain/],
  [1008, 174915, 'Pão, sírio (pita), branco', 'Cereais e derivados', /^Bread, pita, white, enriched/],
  [1009, 171646, 'Granola', 'Cereais e derivados', /^Cereals ready-to-eat, granola, homemade/],
  [1010, 168322, 'Bacon, frito', 'Carnes e derivados', /^Pork, cured, bacon, pre-sliced, cooked, pan-fried/],
  [1011, 171633, 'Salsicha, cozida', 'Carnes e derivados', /^Frankfurter, meat and poultry, cooked, boiled/],
  [1012, 175177, 'Tilápia, cozida', 'Pescados e frutos do mar', /^Fish, tilapia, cooked, dry heat/],
  [1013, 170317, 'Pizza, de queijo, massa tradicional, assada', 'Outros alimentos industrializados', /^Pizza, cheese topping, regular crust, frozen, cooked/],
  [1014, 167575, 'Sorvete, de creme', 'Leite e derivados', /^Ice creams, vanilla$/],
  [1015, 171304, 'Iogurte, grego, natural, integral', 'Leite e derivados', /^Yogurt, Greek, plain, whole milk/],
  [1016, 173418, 'Queijo, cream cheese', 'Leite e derivados', /^Cheese, cream$/],
  [1017, 168556, 'Catchup', 'Miscelâneas', /^Catsup$/],
  [1018, 173190, 'Vinho, tinto, de mesa', 'Bebidas (alcoólicas e não alcoólicas)', /^Alcoholic beverage, wine, table, red/],
  [1019, 174837, 'Vinho, branco, de mesa', 'Bebidas (alcoólicas e não alcoólicas)', /^Alcoholic beverage, wine, table, white$/],
  [1020, 174832, 'Bebida de amêndoas, sem açúcar', 'Bebidas (alcoólicas e não alcoólicas)', /^Beverages, almond milk, unsweetened/],
];

const ler = (arq) => readFileSync(`${DIR}/${arq}`, 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, -1).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')));
const [cabF, ...food] = ler('food.csv');
const [cabN, ...fn] = ler('food_nutrient.csv');
const iF = (c) => cabF.indexOf(c), iN = (c) => cabN.indexOf(c);
const desc = new Map(food.map(l => [l[iF('fdc_id')], l[iF('description')]]));
const NUT = { kcal: '1008', prot: '1003', gord: '1004', carb: '1005', fibra: '1079' };
const valores = new Map();
for (const l of fn) {
  const nid = l[iN('nutrient_id')];
  if (!Object.values(NUT).includes(nid)) continue;
  const id = l[iN('fdc_id')];
  if (!valores.has(id)) valores.set(id, {});
  valores.get(id)[nid] = Number(l[iN('amount')]);
}
const r1 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);

const saida = [];
for (const [id, fdc, nome, cat, esperado] of MANIFESTO) {
  const d = desc.get(String(fdc));
  if (!d) throw new Error(`fdc_id ${fdc} (${nome}) não existe no CSV`);
  if (!esperado.test(d)) throw new Error(`fdc_id ${fdc} é "${d}", e não o que se esperava para "${nome}". Abortado.`);
  const v = valores.get(String(fdc)) ?? {};
  if (v[NUT.kcal] == null) throw new Error(`fdc_id ${fdc} (${nome}) sem energia (kcal)`);
  saida.push({
    id, nome, cat, kcal: r1(v[NUT.kcal]), prot: r1(v[NUT.prot]), gord: r1(v[NUT.gord]), carb: r1(v[NUT.carb]), fibra: r1(v[NUT.fibra]),
    fonte: 'USDA', fdcId: fdc, original: d, publicado: PUBLICADO,
  });
}
if (new Set(saida.map(a => a.id)).size !== saida.length) throw new Error('ids locais repetidos');
writeFileSync(OUT, JSON.stringify(saida, null, 1) + '\n');
console.log(`Complementos USDA: ${saida.length} alimentos → ${OUT}`);
