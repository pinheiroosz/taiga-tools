// Gera src/icons.js com SÓ os ícones do Lucide usados pelo app (nada de bundler nem 1 MB de ícones).
// Uso: npm run icons   (adicione o nome aqui para usar outro ícone: https://lucide.dev/icons)
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

// ícones da interface + ícones que podem ser escolhidos para as pastas
const UI = ['plus', 'pin', 'settings', 'x', 'grip', 'external-link', 'pencil', 'trash', 'palette', 'check', 'undo-2', 'layout-grid', 'download', 'rotate-ccw-clock', 'app-window', 'file-plus', 'search', 'store', 'loader', 'ellipsis', 'type', 'layout-dashboard', 'shapes', 'layers', 'keyboard', 'folder-plus-corner', 'monitor','square','rotate-ccw', 'panel-left', 'panel-right', 'panel-top', 'mouse-pointer-click', 'arrow-left-right'];
const FOLDER_ICONS = [
  'folder', 'shield-exclamation-point', 'shield', 'bug', 'lock', 'key-round', 'terminal', 'network', 'wifi', 'radar',
  'database', 'server', 'cloud', 'cpu', 'code-xml', 'git-branch', 'wrench', 'globe', 'compass', 'sparkles',
  'bot', 'brain', 'layers', 'package', 'book-open', 'briefcase', 'rocket', 'zap', 'star', 'gamepad-2', 'headphones', 'image',
];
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
