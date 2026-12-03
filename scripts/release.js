// Publica uma nova versão do Taiga: sobe a versão, gera o instalador, faz commit + tag, envia para o GitHub
// e cria a Release com o instalador anexado.
//
// Uso:
//   npm run release                       # sobe o PATCH (1.1.0 -> 1.1.1)
//   npm run release -- minor              # sobe o MINOR (1.1.1 -> 1.2.0); também: major
//   npm run release -- 1.3.0              # versão exata
//   npm run release -- patch --message "texto do commit"
//
// Requer: git e GitHub CLI (gh) autenticado. Em branch diferente de "main" a Release sai como pré-lançamento.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const pkgFile = path.join(root, 'package.json');

function run(cmd, args, { shell = false, env } = {}) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell, env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`falhou: ${cmd} ${args.join(' ')}`);
}
function out(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : '';
}

// ---- argumentos ----
const argv = process.argv.slice(2);
const mi = argv.indexOf('--message');
const message = mi >= 0 ? argv[mi + 1] : '';
const bump = argv.find((a, i) => !a.startsWith('--') && i !== mi + 1) || 'patch';
if (!/^(patch|minor|major|\d+\.\d+\.\d+)$/.test(bump)) throw new Error(`versão inválida: "${bump}" (use patch, minor, major ou X.Y.Z)`);

const branch = out('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
if (!branch || branch === 'HEAD') throw new Error('não está em uma branch');
if (!out('gh', ['auth', 'status'])) console.warn('aviso: não consegui confirmar o login do gh; a publicação pode falhar');

// ---- 1) versão ----
run('npm', ['version', bump, '--no-git-tag-version'], { shell: true });
const version = JSON.parse(fs.readFileSync(pkgFile, 'utf8')).version;
const tag = `v${version}`;
if (out('git', ['tag', '--list', tag])) throw new Error(`a tag ${tag} já existe: escolha outra versão`);
console.log(`\n== Taiga ${version} (branch ${branch}) ==\n`);

// ---- 2) instalador ----
run('npm', ['run', 'dist'], { shell: true, env: { CSC_IDENTITY_AUTO_DISCOVERY: 'false' } });
const installer = path.join(root, 'dist', `Taiga Setup ${version}.exe`);
if (!fs.existsSync(installer)) throw new Error(`instalador não encontrado: ${installer}`);

// ---- 3) commit + tag ----
const prevTag = out('git', ['describe', '--tags', '--abbrev=0']);
run('git', ['add', '-A']);
const dirty = out('git', ['status', '--porcelain']);
if (dirty) run('git', ['commit', '-q', '-m', message || `Taiga ${version}`]);
run('git', ['tag', '-a', tag, '-m', `Taiga ${version}`]);

// ---- 4) notas da versão: commits desde a tag anterior ----
const range = prevTag ? [`${prevTag}..HEAD`] : [];
const subjects = out('git', ['log', ...range, '--pretty=%s']).split('\n').filter((l) => l && !/^Taiga \d+\.\d+\.\d+$/.test(l));
const notes = [`## Taiga ${version}`, '', ...(subjects.length ? subjects.map((s) => `- ${s}`) : ['- Melhorias e correções.']), '', 'Baixe **Taiga Setup** abaixo e execute. Seus dados são mantidos.'].join('\n');
const notesFile = path.join(os.tmpdir(), `taiga-notes-${version}.md`);
fs.writeFileSync(notesFile, notes);

// ---- 5) envia e publica ----
run('git', ['push', 'origin', branch]);
run('git', ['push', 'origin', tag]);
const args = ['release', 'create', tag, installer, '--title', `Taiga ${version}`, '--notes-file', notesFile, '--target', branch];
if (branch !== 'main') args.push('--prerelease');
run('gh', args);
fs.rmSync(notesFile, { force: true });
console.log(`\nPublicado: ${out('gh', ['release', 'view', tag, '--json', 'url', '-q', '.url'])}`);
