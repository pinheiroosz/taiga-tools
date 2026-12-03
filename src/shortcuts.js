// Troca o ícone dos atalhos (.lnk) que abrem o Taiga.
// O ícone gravado dentro do .exe é fixo; o que dá para acompanhar o tema é o ícone dos ATALHOS: Menu Iniciar,
// Área de Trabalho e botão fixado na barra de tarefas. Só mexe em atalhos cujo destino é o executável do Taiga.
const fs = require('fs');
const path = require('path');
const { shell } = require('electron');

const isLnk = (name) => /\.lnk$/i.test(name);

// atalhos soltos na pasta; no Menu Iniciar também olha um nível de subpasta (ex.: Programas\Taiga\Taiga.lnk)
function listLinks(dir, oneLevelDeeper) {
  let items;
  try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const it of items) {
    const full = path.join(dir, it.name);
    if (it.isFile() && isLnk(it.name)) out.push(full);
    else if (it.isDirectory() && oneLevelDeeper) {
      try { for (const f of fs.readdirSync(full)) if (isLnk(f)) out.push(path.join(full, f)); } catch { /* sem acesso */ }
    }
  }
  return out;
}

function defaultShortcutDirs(app) {
  const appData = app.getPath('appData');
  return [
    { dir: app.getPath('desktop'), deep: false },
    { dir: path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), deep: true },
    { dir: path.join(appData, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar'), deep: false },
  ];
}

// iconFile: .ico novo (ou o próprio .exe para voltar ao ícone padrão). Devolve quantos atalhos foram alterados.
function updateShortcutIcons(iconFile, { exe, dirs }) {
  const target = String(exe).toLowerCase();
  let changed = 0;
  for (const { dir, deep } of dirs) {
    for (const link of listLinks(dir, deep)) {
      try {
        const d = shell.readShortcutLink(link);
        if (!d.target || d.target.toLowerCase() !== target) continue; // não é atalho do Taiga
        if ((d.icon || '').toLowerCase() === iconFile.toLowerCase() && (d.iconIndex || 0) === 0) continue;
        if (shell.writeShortcutLink(link, 'update', { icon: iconFile, iconIndex: 0 })) changed++;
      } catch { /* atalho inválido ou sem permissão: ignora */ }
    }
  }
  return changed;
}

module.exports = { updateShortcutIcons, defaultShortcutDirs };
