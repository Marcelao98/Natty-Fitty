/**
 * Cliente do Open Food Facts do app: a rede de verdade (fetch do navegador/Tauri) por trás da validação do núcleo.
 * Só é chamado quando a pessoa dá um código de barras (ou o modelo consulta um produto), nunca em segundo plano.
 * O OFF libera CORS para o navegador. O navegador não deixa trocar o User-Agent, então a consulta vai sem nome de app.
 */
import { criarClienteOff, type ProvedorProdutos } from '@natty-fit/core';

let cliente: ProvedorProdutos | null = null;

/** Um cliente só, para o cache em memória valer entre mensagens. */
export function clienteOff(): ProvedorProdutos {
  cliente ??= criarClienteOff({ fetch: (url, init) => fetch(url, { signal: init?.signal }) });
  return cliente;
}
