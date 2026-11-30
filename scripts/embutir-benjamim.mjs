// Embute o servidor do Benjamim (um arquivo .mjs) no app de desktop da Natty.
// Fonte: a última versão COMMITADA do Benjamim (git archive HEAD), nunca o trabalho em andamento.
//   BENJAMIM_DIR=/caminho/do/Benjamim  (padrão: ../Benjamim ao lado deste repositório)
//   sem o repositório local, clona https://github.com/Marcelao98/Benjamim
// Saída: apps/natty-fit/src-tauri/recursos/benjamim.mjs (fora do git; gerado no build)
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'apps/natty-fit/src-tauri/recursos/benjamim.mjs');
if (existsSync(saida) && !process.argv.includes('--forcar')) {
  console.log('benjamim.mjs já existe (use --forcar para gerar de novo)');
  process.exit(0);
}
const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
const tmp = mkdtempSync(join(tmpdir(), 'natty-benjamim-'));
try {
  const local = process.env.BENJAMIM_DIR ?? resolve(raiz, '../Benjamim');
  if (existsSync(join(local, '.git'))) {
    console.log(`Benjamim: ${local} @ ${sh('git rev-parse --short HEAD', local)} (commitado)`);
    sh(`git archive HEAD | tar -x -C "${tmp}"`, local);
  } else {
    console.log('Benjamim: clonando do GitHub');
    sh(`git clone --depth 1 https://github.com/Marcelao98/Benjamim "${tmp}"`, raiz);
  }
  sh('pnpm install --frozen-lockfile', tmp);
  mkdirSync(dirname(saida), { recursive: true });
  const { build } = await import('esbuild');
  await build({
    entryPoints: [join(tmp, 'packages/server/src/cli.ts')],
    absWorkingDir: join(tmp, 'packages/server'),
    bundle: true, platform: 'node', format: 'esm', target: 'node22',
    conditions: ['@benjamim/source'],
    outfile: saida,
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    logLevel: 'warning',
  });
  console.log(`ok: ${saida}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
