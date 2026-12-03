// Gera src/icons.js com SÓ os ícones do Lucide usados pelo app (nada de bundler nem 1 MB de ícones).
// Uso: npm run icons   (adicione o nome aqui para usar outro ícone: https://lucide.dev/icons)
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

// ícones da interface + ícones que podem ser escolhidos para as pastas
const UI = ['plus', 'pin', 'settings', 'x', 'grip', 'external-link', 'pencil', 'trash', 'palette', 'check', 'undo-2', 'layout-grid', 'download', 'rotate-ccw-clock', 'app-window', 'file-plus', 'search', 'store', 'loader', 'ellipsis', 'type', 'layout-dashboard', 'shapes', 'layers', 'keyboard', 'folder-plus-corner', 'monitor','square','rotate-ccw', 'panel-left', 'panel-right', 'panel-top', 'mouse-pointer-click', 'arrow-left-right'];
const FOLDER_GROUPS = [
  ['Geral', ['folder', 'folder-open', 'star', 'heart', 'bookmark', 'flag', 'archive', 'inbox', 'package', 'layers', 'puzzle', 'gift']],
  ['Segurança', ['shield-exclamation-point', 'shield', 'bug', 'lock', 'key-round', 'vault', 'globe-lock', 'radar', 'terminal']],
  ['Rede e dados', ['network', 'wifi', 'database', 'server', 'cloud', 'hard-drive', 'cpu', 'globe', 'link', 'share-2']],
  ['Desenvolvimento e IA', ['code-xml', 'git-branch', 'wrench', 'cog', 'rocket', 'zap', 'bot', 'brain', 'sparkles']],
  ['Comunicação', ['message-circle', 'messages-square', 'mail', 'phone', 'video', 'users', 'user', 'send', 'at-sign', 'megaphone', 'bell', 'headset']],
  ['Mídia e jogos', ['image', 'camera', 'film', 'clapperboard', 'tv', 'radio', 'mic', 'headphones', 'gamepad-2', 'dices', 'swords', 'trophy']],
  ['Trabalho e finanças', ['briefcase', 'calendar', 'clipboard-list', 'list-checks', 'file-text', 'calculator', 'chart-line', 'wallet', 'credit-card', 'banknote', 'bitcoin', 'shopping-cart', 'newspaper']],
  ['Criação e estudo', ['palette', 'brush', 'pen-tool', 'scissors', 'printer', 'book-open', 'graduation-cap']],
  ['Dia a dia', ['house', 'map-pin', 'plane', 'car', 'utensils', 'coffee', 'leaf', 'sun', 'moon', 'flame', 'dumbbell', 'smartphone', 'monitor', 'compass']],
];
const FOLDER_ICONS = FOLDER_GROUPS.flatMap(([, list]) => list);
const NAMES = [...new Set([...UI, ...FOLDER_ICONS])];

(async () => {
  const dir = path.join(__dirname, '..', 'node_modules', 'lucide', 'dist', 'esm', 'icons');
  const nodes = {};
  for (const n of NAMES) {
    const file = path.join(dir, n + '.mjs');
    if (!fs.existsSync(file)) { console.error('ícone inexistente no Lucide:', n); process.exitCode = 1; continue; }
    const mod = await import(pathToFileURL(file).href);
    nodes[n] = mod.default;
  }
  const out = `// GERADO por scripts/build-icons.js a partir do Lucide (https://lucide.dev, licença ISC). Não edite à mão.
(function () {
  const NODES = ${JSON.stringify(nodes)};
  const NS = 'http://www.w3.org/2000/svg';

  // cria o <svg> de um ícone do Lucide; herda a cor do texto (currentColor)
  window.FOLDER_ICONS = ${JSON.stringify(FOLDER_ICONS)};
  window.FOLDER_ICON_GROUPS = ${JSON.stringify(FOLDER_GROUPS)};
  window.icon = function (name, size = 16, strokeWidth = 2) {
    const svg = document.createElementNS(NS, 'svg');
    const attrs = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': strokeWidth, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'lucide lucide-' + name, 'aria-hidden': 'true' };
    for (const k in attrs) svg.setAttribute(k, attrs[k]);
    for (const [tag, a] of NODES[name] || NODES.folder) {
      const el = document.createElementNS(NS, tag);
      for (const k in a) el.setAttribute(k, a[k]);
      svg.appendChild(el);
    }
    return svg;
  };

  // troca <i data-icon="nome" data-size="16"></i> do HTML pelo ícone
  window.hydrateIcons = function (root = document) {
    root.querySelectorAll('i[data-icon]').forEach((el) => {
      el.replaceWith(window.icon(el.dataset.icon, Number(el.dataset.size) || 16, Number(el.dataset.stroke) || 2));
    });
  };
})();
`;
  fs.writeFileSync(path.join(__dirname, '..', 'src', 'icons.js'), out);
  console.log('src/icons.js ->', NAMES.join(', '), `(${out.length} bytes)`);
})();
