const $ = (id) => document.getElementById(id);
const grid = $('grid');
const tabsEl = $('tabs');
const toastEl = $('toast');
const dropzone = $('dropzone');
const content = $('content');
const panel = $('panel');
const settingsEl = $('settings');
const popEl = $('popover');
const tipEl = $('tooltip');

let state = { active: null, folders: [], apps: [], settings: { iconSize: 58, fontScale: 1, showLabels: true, theme: 'taiga', material: 'acrylic', opacity: null, animations: true, rememberPosition: true, pinned: false, closeOnBlur: false, launchAtLogin: false, layout: { mode: 'float', edge: 'left', align: 'center', visibility: 'fixed', display: null } }, badge: false, displays: [], recent: false, layoutNow: null, settingsSession: false, uiSection: 'theme' };
let dragIndex = -1;
let dragAppId = null;
let popFolderId = null;
let toastTimer;

const animOn = () => state.settings.animations && !matchMedia('(prefers-reduced-motion: reduce)').matches;
// fade de abertura no painel (e não no #content): assim o backdrop-filter dos badges continua vendo o fundo colorido
function fadePanel() {
  panel.classList.remove('fadein');
  void panel.offsetWidth;
  panel.classList.add('fadein');
  setTimeout(() => panel.classList.remove('fadein'), 400);
}

const hue = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

// ---------- menu lateral compacto ----------
// No menu lateral a interface vira uma barra só de ícones (como a barra de tarefas). Com as configurações
// abertas ela volta ao formato completo (precisa de espaço), e o badge (recolhido) tem layout próprio.
// layout em uso AGORA: enquanto as configurações estão abertas o main devolve "solta" (o escolhido só volta ao fechar)
// No menu lateral as configurações abrem numa janela PRÓPRIA (a mesma página, carregada com #settings), e o menu
// continua visível na outra janela, se atualizando ao vivo.
const IS_SETTINGS_WINDOW = location.hash === '#settings';
document.body.classList.toggle('settings-window', IS_SETTINGS_WINDOW);
const storedDock = () => state.settings.layout.mode === 'dock';
const nowLayout = () => (IS_SETTINGS_WINDOW ? { mode: 'float', edge: 'left', align: 'center', visibility: 'fixed', display: null } : (state.layoutNow || state.settings.layout));
const isDockMode = () => nowLayout().mode === 'dock';
const pickerEl = $('picker');
const pickerOpen = () => pickerEl.classList.contains('open');
const welcomeEl = $('welcome');
const welcomeOpen = () => welcomeEl.classList.contains('open');
const isCompact = () => isDockMode() && !state.badge && !pickerOpen();
let clickThrough = false;
function setClickThrough(v) {
  if (v === clickThrough) return;
  clickThrough = v;
  window.taiga.setClickThrough(v);
}
function syncCompact() {
  const c = isCompact();
  document.body.classList.toggle('compact', c);
  document.body.classList.toggle('dockgrid', c || !!state.badge); // barra e badge alinhados pela mesma grade
  if (!c) setClickThrough(false);
}
// janela maior que a barra: a parte vazia deixa o clique passar para o que está atrás
document.addEventListener('mousemove', (e) => {
  if (!document.body.classList.contains('compact')) return;
  setClickThrough(!e.target.closest?.('#content, #popover, #tooltip, #toast'));
});

// ---------- aviso (toast), com ação opcional ----------
function toast(msg, action) {
  toastEl.replaceChildren(document.createTextNode(msg));
  toastEl.classList.toggle('has-action', !!action);
  if (action) {
    const b = document.createElement('button');
    b.className = 'toast-action';
    b.append(icon(action.icon || 'undo-2', 13), document.createTextNode(action.label));
    b.addEventListener('click', () => { toastEl.classList.remove('show'); action.run(); });
    toastEl.appendChild(b);
  }
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), action ? 6000 : 2600);
}

// ---------- posicionamento de tooltip / popover (sempre dentro do painel) ----------
function placeFloating(el, anchor, gap = 8) {
  const pr = panel.getBoundingClientRect();
  const a = anchor.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight;
  const edge = nowLayout().edge;
  if (document.body.classList.contains('compact') && edge !== 'top') {
    // barra vertical: popover/dica aparecem AO LADO do ícone, no lado de dentro da tela
    const right = edge === 'left';
    const x = right ? a.right + gap : a.left - w - gap;
    const y = Math.min(Math.max(a.top + a.height / 2 - h / 2, pr.top + 8), pr.bottom - h - 8);
    el.style.left = Math.min(Math.max(x, pr.left + 8), pr.right - w - 8) + 'px';
    el.style.top = y + 'px';
    el.style.transformOrigin = `${right ? '0' : '100%'} ${a.top + a.height / 2 - y}px`;
    return;
  }
  const left = Math.min(Math.max(a.left + a.width / 2 - w / 2, pr.left + 8), pr.right - w - 8);
  let top = a.bottom + gap;
  let below = true;
  if (top + h > pr.bottom - 8) { top = a.top - h - gap; below = false; }
  top = Math.max(top, pr.top + 8);
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  el.style.transformOrigin = `${a.left + a.width / 2 - left}px ${below ? '0' : '100%'}`;
}

// ---------- tooltip personalizado ([data-tip]) ----------
let tipTarget = null;
let tipTimer;
function hideTip() {
  clearTimeout(tipTimer);
  tipEl.classList.remove('show');
  tipTarget = null;
}
function showTip(t) {
  tipEl.replaceChildren(document.createTextNode(t.dataset.tip));
  if (t.dataset.kbd) { const k = document.createElement('kbd'); k.textContent = t.dataset.kbd; tipEl.appendChild(k); }
  placeFloating(tipEl, t, 9);
  tipEl.classList.add('show');
}
document.addEventListener('mouseover', (e) => {
  const t = e.target.closest?.('[data-tip]');
  if (t === tipTarget) return;
  const wasShown = tipEl.classList.contains('show');
  hideTip();
  if (!t) return;
  tipTarget = t;
  tipTimer = setTimeout(() => showTip(t), wasShown ? 40 : 380);
});
document.addEventListener('mouseleave', hideTip);
document.addEventListener('mousedown', hideTip);
document.addEventListener('wheel', hideTip, { passive: true });

// ---------- popover de ações (estilo iOS) ----------
let popAnchor = null;
let popTimer;
function hidePopover() {
  clearTimeout(popTimer);
  delete popEl.dataset.sticky;
  popEl.classList.remove('show');
  popAnchor?.classList.remove('lifted');
  popAnchor = null;
}
function scheduleHidePopover() {
  clearTimeout(popTimer);
  if (popEl.dataset.sticky) return; // renomeando: só fecha com Enter/Esc/clique fora
  popTimer = setTimeout(hidePopover, 230);
}
popEl.addEventListener('mouseenter', () => { clearTimeout(popTimer); clearTimeout(collapseTimer); });
popEl.addEventListener('mouseleave', scheduleHidePopover);

function popItem({ iconName, label, danger, disabled, run, arm }) {
  const b = document.createElement('button');
  b.className = 'pop-item' + (danger ? ' danger' : '');
  b.setAttribute('role', 'menuitem');
  b.disabled = !!disabled;
  const l = document.createElement('span');
  l.textContent = label;
  b.append(l, icon(iconName, 16));
  let armed = false;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (arm && !armed) { // exclusão em dois cliques
      armed = true;
      b.classList.add('armed');
      l.textContent = arm;
      setTimeout(() => { armed = false; b.classList.remove('armed'); l.textContent = label; }, 3200);
      return;
    }
    run();
  });
  return b;
}

function openPopover(anchor, nodes) {
  clearTimeout(popTimer);
  hideTip();
  popAnchor?.classList.remove('lifted');
  popAnchor = anchor;
  if (anchor.classList.contains('tile')) anchor.classList.add('lifted');
  popEl.replaceChildren(...nodes);
  placeFloating(popEl, anchor, 8);
  popEl.classList.add('show');
}

// campo de renomear dentro de um popover (usado no menu compacto, onde não há rótulo para editar)
function openRenamePopover(anchor, old, maxLen, onSave) {
  const input = document.createElement('input');
  input.className = 'pop-input';
  input.value = old;
  input.maxLength = maxLen;
  input.spellcheck = false;
  const hint = document.createElement('div');
  hint.className = 'pop-hint';
  hint.textContent = 'Enter salva · Esc cancela';
  openPopover(anchor, [popTitle('Renomear'), input, hint]);
  popEl.dataset.sticky = '1';
  input.focus({ preventScroll: true });
  input.select();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    hidePopover();
    if (save && input.value.trim() && input.value.trim() !== old) await onSave(input.value);
    refresh();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => setTimeout(() => finish(true), 120));
}

const popTitle = (text) => { const d = document.createElement('div'); d.className = 'pop-title'; d.textContent = text; return d; };
const popSep = () => { const d = document.createElement('div'); d.className = 'pop-sep'; return d; };

function openAppPopover(anchor, app) {
  openPopover(anchor, [
    popTitle(app.name),
    popItem({ iconName: 'external-link', label: 'Abrir', run: () => { hidePopover(); launch(app.id); } }),
    popItem({ iconName: 'pencil', label: 'Renomear', run: () => { hidePopover(); startRenameApp(app.id); } }),
    popSep(),
    ...(state.recent ? [popItem({ iconName: 'x', label: 'Remover dos recentes', run: async () => { hidePopover(); await window.taiga.removeRecent(app.id); refresh(); } })] : [popItem({
      iconName: 'trash', label: 'Excluir', danger: true,
      run: async () => {
        hidePopover();
        const snap = await window.taiga.removeApp(app.id);
        await refresh();
        toast(`"${app.name}" removido do Taiga`, { label: 'Desfazer', run: async () => { await window.taiga.restoreApp(snap); refresh({ animate: true }); } });
      },
    })]),
  ]);
}

function openFolderPopover(anchor, folder) {
  if (folder.special) {
    openPopover(anchor, [
      popTitle(folder.name),
      popItem({ iconName: 'trash', label: 'Limpar recentes', danger: true, run: async () => { hidePopover(); await window.taiga.clearRecent(); await refresh(); toast('Recentes limpos'); } }),
    ]);
    return;
  }
  const showIcons = () => {
    const wrap = document.createElement('div');
    wrap.className = 'pop-icons';
    for (const [group, names] of window.FOLDER_ICON_GROUPS) {
      const cap = document.createElement('div');
      cap.className = 'pop-group';
      cap.textContent = group;
      wrap.appendChild(cap);
      for (const name of names) {
        const b = document.createElement('button');
        b.className = name === (folder.icon || 'folder') ? 'sel' : '';
        b.dataset.tip = name;
        b.append(icon(name, 18));
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          await window.taiga.setFolderIcon(folder.id, name);
          hidePopover();
          refresh();
        });
        wrap.appendChild(b);
      }
    }
    popEl.replaceChildren(popTitle('Ícone da pasta'), wrap);
    placeFloating(popEl, anchor, 8);
  };
  openPopover(anchor, [
    popTitle(folder.name),
    popItem({ iconName: 'pencil', label: 'Renomear', run: () => { hidePopover(); startRename(folder.id); } }),
    popItem({ iconName: 'palette', label: 'Alterar ícone', run: showIcons }),
    popSep(),
    popItem({
      iconName: 'trash', label: 'Excluir pasta', danger: true, disabled: state.folders.length < 2, arm: 'Clique para confirmar',
      run: async () => { hidePopover(); await window.taiga.deleteFolder(folder.id); await refresh({ animate: true }); toast(`Pasta "${folder.name}" excluída`); },
    }),
  ]);
}

// ---------- temas ----------
const THEMES = [
  { id: 'taiga', name: 'Taiga', tone: 'dark', bg: '#0B3A33', dots: ['#8FE3C0', '#2FA67F'] },
  { id: 'taiga-light', name: 'Taiga Claro', tone: 'light', bg: '#E4F4EC', dots: ['#17604F', '#2FA67F'] },
  { id: 'taiga-glass', name: 'Taiga Glass', tone: 'dark', bg: 'radial-gradient(circle at 20% 25%,#2FA67F,transparent 55%),radial-gradient(circle at 85% 30%,#8FE3C0,transparent 55%),radial-gradient(circle at 55% 95%,#17604F,transparent 55%),#0B3A33', dots: ['#E4F4EC', '#8FE3C0'] },
  { id: 'system', name: 'Sistema', bg: 'linear-gradient(115deg,#12141c 50%,#f2f3f8 50%)', dots: ['#6ea8ff', '#2f6bff'] },
  { id: 'dark', name: 'Escuro', bg: '#12141c', dots: ['#6ea8ff', '#a78bfa'] },
  { id: 'light', name: 'Claro', bg: '#f4f5fa', dots: ['#2f6bff', '#7c4dff'] },
  { id: 'glass', name: 'Liquid Glass', bg: 'radial-gradient(circle at 20% 25%,#5e8cff,transparent 55%),radial-gradient(circle at 85% 30%,#ff5cb8,transparent 55%),radial-gradient(circle at 55% 95%,#40e0d0,transparent 55%),#1e2444', dots: ['#ffffff', '#9ecbff'] },
  { id: 'glass-light', name: 'Glass Claro', bg: 'radial-gradient(circle at 20% 25%,#78aaff,transparent 55%),radial-gradient(circle at 85% 30%,#ff96c8,transparent 55%),radial-gradient(circle at 55% 95%,#96ebc8,transparent 55%),#f3f6ff', dots: ['#11162a', '#2f6bff'] },
  { id: 'neon', name: 'Neon', bg: '#08061a', dots: ['#00f0ff', '#ff2bd6'] },
  { id: 'dracula', name: 'Dracula', bg: '#282a36', dots: ['#bd93f9', '#ff79c6'] },
  { id: 'nord', name: 'Nord', bg: '#2e3440', dots: ['#88c0d0', '#81a1c1'] },
  { id: 'matrix', name: 'Matrix', bg: '#020c06', dots: ['#00ff66', '#7cff00'] },
  { id: 'sunset', name: 'Pôr do sol', bg: 'linear-gradient(135deg,#2c1228,#7a2a4a)', dots: ['#ff7a59', '#ffb347'] },
];

const FONTS = [
  { id: 'poppins', name: 'Poppins Medium', family: '"Poppins",sans-serif' },
  { id: 'default', name: 'Windows (Segoe UI)', family: '"Segoe UI Variable Text","Segoe UI",sans-serif' },
  { id: 'system', name: 'Sistema', family: 'system-ui,sans-serif' },
  { id: 'manrope', name: 'Manrope', family: '"Manrope Variable"' },
  { id: 'inter', name: 'Inter', family: '"Inter Variable"' },
  { id: 'outfit', name: 'Outfit', family: '"Outfit Variable"' },
  { id: 'sora', name: 'Sora', family: '"Sora Variable"' },
  { id: 'dm-sans', name: 'DM Sans', family: '"DM Sans Variable"' },
  { id: 'plus-jakarta-sans', name: 'Plus Jakarta Sans', family: '"Plus Jakarta Sans Variable"' },
  { id: 'space-grotesk', name: 'Space Grotesk', family: '"Space Grotesk Variable"' },
  { id: 'geist', name: 'Geist', family: '"Geist Variable"' },
  { id: 'jetbrains-mono', name: 'JetBrains Mono', family: '"JetBrains Mono Variable",monospace' },
];

const LIGHT_THEMES = new Set(['light', 'glass-light', 'taiga-light']);
const themeTone = (id) => (LIGHT_THEMES.has(id) ? 'light' : 'dark'); // escolhe a versão do logo para fundo claro/escuro
// ícone do app que cada tema usa no modo automático (o main tem o mesmo mapa; aqui só serve para a prévia)
const THEME_ICON = {
  taiga: 'taiga', 'taiga-light': 'taiga', 'taiga-glass': 'taiga', system: 'sistema', dark: 'escuro', light: 'claro', neon: 'neon',
  glass: 'liquid-glass', 'glass-light': 'glass-claro', dracula: 'dracula', nord: 'nord', matrix: 'matrix', sunset: 'por-do-sol',
};
const effectiveIcon = (s) => (s.appIcon && s.appIcon !== 'auto' ? s.appIcon : THEME_ICON[s.theme] || 'taiga');

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const resolveTheme = (id) => (id === 'system' ? (darkQuery.matches ? 'dark' : 'light') : id);

// cor de texto legível sobre uma cor (hex ou rgb/rgba): escuro sobre cores claras, claro sobre escuras
function contrastOn(color) {
  let r = 0, g = 0, b = 0, a = 1;
  const c = String(color).trim();
  let m;
  if ((m = c.match(/^#([0-9a-f]{3,8})$/i))) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((x) => x + x).join('');
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    if (h.length === 8) a = parseInt(h.slice(6, 8), 16) / 255;
  } else if ((m = c.match(/rgba?\(([^)]+)\)/i))) {
    const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    [r, g, b] = v; if (v.length > 3) a = v[3];
  }
  // alpha < 1 sobre um painel escuro: mistura com o fundo escuro para estimar a cor que se vê
  const mix = (x) => x * a + 20 * (1 - a);
  const lum = (0.2126 * mix(r) + 0.7152 * mix(g) + 0.0722 * mix(b)) / 255;
  return lum > 0.5 ? '#0b1020' : '#f6fbf8';
}

// variante do tema: troca as cores primária e secundária (e o texto sobre a primária acompanha)
function applyThemeSwap(s) {
  const root = document.documentElement;
  for (const v of ['--accent', '--accent2', '--on-accent']) root.style.removeProperty(v);
  if (!(s.themeSwap || {})[s.theme]) return;
  const cs = getComputedStyle(root);
  const a1 = cs.getPropertyValue('--accent').trim(), a2 = cs.getPropertyValue('--accent2').trim();
  if (!a1 || !a2) return;
  root.style.setProperty('--accent', a2);
  root.style.setProperty('--accent2', a1);
  root.style.setProperty('--on-accent', contrastOn(a2));
}

function applySettings(s) {
  state.settings = s;
  const root = document.documentElement;
  root.dataset.theme = resolveTheme(s.theme);
  root.dataset.tone = themeTone(root.dataset.theme);
  applyThemeSwap(s);
  root.dataset.font = s.font || 'default';
  if (s.opacity === null || s.opacity === undefined) root.style.removeProperty('--alpha');
  else root.style.setProperty('--alpha', String(s.opacity));
  document.body.classList.toggle('solid', s.material === 'none');
  document.body.classList.toggle('no-anim', !s.animations);
  document.body.classList.toggle('no-plate', s.iconBg === false);
  $('iconBg').checked = s.iconBg !== false;

  const L = s.layout || { mode: 'float', edge: 'left', align: 'center', visibility: 'fixed', display: null };
  const N = nowLayout();
  document.body.dataset.mode = N.mode;
  document.body.dataset.edge = N.edge;
  document.body.dataset.vis = N.visibility;
  document.body.dataset.align = N.align;
  document.body.dataset.material = s.material;
  settingsEl.dataset.mode = L.mode; // linhas só da janela solta seguem o layout ESCOLHIDO
  settingsEl.dataset.vis = L.visibility;
  syncSeg('lmode', L.mode);
  syncSeg('ledge', L.edge);
  syncSeg('lalign', L.align);
  syncSeg('lvis', L.visibility);
  const ends = L.edge === 'top' ? ['Esquerda', 'Direita'] : ['Topo', 'Base']; // o alinhamento muda de significado conforme a borda
  document.querySelector('#lalign [data-v="start"]').textContent = ends[0];
  document.querySelector('#lalign [data-v="end"]').textContent = ends[1];
  $('pin').dataset.tip = N.mode === 'dock' && N.visibility === 'ondemand' ? 'Manter expandido (não recolhe ao tirar o mouse)' : 'Manter por cima das outras janelas';
  const bd = s.badge || { size: 52, opacity: 100 }; // badge do menu lateral sob demanda
  document.documentElement.style.setProperty('--bsize', bd.size + 'px');
  document.documentElement.style.setProperty('--badge-op', String(bd.opacity / 100));
  $('badgeSize').value = bd.size; $('badgeSizeOut').textContent = bd.size + 'px'; $('badgeSizeReset').style.visibility = bd.size === 52 ? 'hidden' : 'visible';
  $('badgeOpacity').value = bd.opacity; $('badgeOpacityOut').textContent = bd.opacity + '%'; $('badgeOpacityReset').style.visibility = bd.opacity === 100 ? 'hidden' : 'visible';

  const iconSrc = `assets/icons/${effectiveIcon(s)}.svg`; // badge e cabeçalho mostram o ícone do app (automático ou escolhido)
  if ($('headIcon').getAttribute('src') !== iconSrc) { $('headIcon').src = iconSrc; $('badgeImg').src = iconSrc; }
  applyLayout(s.iconSize, s.showLabels, s.fontScale || 1);
  applyRadius(s);
  $('fontScale').value = Math.round((s.fontScale || 1) * 100);
  $('fontScaleOut').textContent = Math.round((s.fontScale || 1) * 100) + '%';
  $('fontScaleReset').style.visibility = (s.fontScale || 1) === 1 ? 'hidden' : 'visible';
  $('iconSize').value = s.iconSize;
  $('iconSizeOut').textContent = s.iconSize + 'px';
  $('iconSizeReset').style.visibility = s.iconSize === 58 ? 'hidden' : 'visible';
  $('labels').checked = s.showLabels;
  $('pin').setAttribute('aria-pressed', String(s.pinned));
  $('animations').checked = s.animations;
  $('iconShortcuts').checked = s.iconShortcuts !== false;
  syncAppIcons(s);
  $('blur').checked = s.closeOnBlur;
  $('remember').checked = s.rememberPosition;
  $('login').checked = s.launchAtLogin;
  document.querySelectorAll('#themes .theme').forEach((b) => {
    const swapped = !!(s.themeSwap || {})[b.dataset.id];
    b.classList.toggle('swapped', swapped);
    const t = THEMES.find((x) => x.id === b.dataset.id);
    const dots = b.querySelectorAll('.sw i');
    (swapped ? [t.dots[1], t.dots[0]] : t.dots).forEach((c, i) => { if (dots[i]) dots[i].style.background = c; }); // pontos: primária, secundária
    const sel = b.dataset.id === s.theme;
    b.classList.toggle('sel', sel);
    b.setAttribute('aria-checked', String(sel));
  });
  document.querySelectorAll('#fonts .font-opt').forEach((b) => {
    const sel = b.dataset.id === (s.font || 'default');
    b.classList.toggle('sel', sel);
    b.setAttribute('aria-checked', String(sel));
  });
  document.querySelectorAll('#material button').forEach((b) => {
    const sel = b.dataset.v === s.material;
    b.classList.toggle('sel', sel);
    b.setAttribute('aria-checked', String(sel));
  });
  syncOpacity();
  // janela transparente (vidro / menu lateral): o Windows não desfoca o fundo, então Acrílico e Mica viram um visual translúcido
  $('matNote').textContent = state.windowClear && (s.material === 'acrylic' || s.material === 'mica')
    ? 'Em janela transparente (menu lateral ou Liquid Glass) o Windows não consegue desfocar o que está atrás: Acrílico e Mica usam um visual translúcido, sem desfoque.'
    : '';
}

const lay = (patch) => save({ layout: patch }).then(() => refresh({ animate: true }));

function syncSeg(id, value) {
  document.querySelectorAll(`#${id} button`).forEach((b) => {
    const sel = b.dataset.v === String(value);
    b.classList.toggle('sel', sel);
    b.setAttribute('aria-checked', String(sel));
  });
}

// mini-mapa dos monitores (como a tela de exibição do Windows): clique no monitor para levar o Taiga para ele
function buildMonitors() {
  const list = state.displays || [];
  const wrap = $('monitors');
  if (!list.length) { wrap.replaceChildren(); return; }
  const minX = Math.min(...list.map((d) => d.bounds.x)), minY = Math.min(...list.map((d) => d.bounds.y));
  const maxX = Math.max(...list.map((d) => d.bounds.x + d.bounds.width)), maxY = Math.max(...list.map((d) => d.bounds.y + d.bounds.height));
  const W = wrap.clientWidth || 470, H = 150, pad = 14;
  const k = Math.min((W - 2 * pad) / (maxX - minX), (H - 2 * pad) / (maxY - minY));
  const offX = (W - (maxX - minX) * k) / 2, offY = (H - (maxY - minY) * k) / 2;
  const now = state.displayNow;
  const nodes = list.map((d) => {
    const b = document.createElement('button');
    b.className = 'mon' + (d.id === now ? ' sel' : '');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(d.id === now));
    const px = Math.round(d.bounds.width * d.scale), py = Math.round(d.bounds.height * d.scale);
    b.dataset.tip = `${d.label}${d.primary ? ' (principal)' : ''} · ${px}×${py}`;
    b.style.left = Math.round(offX + (d.bounds.x - minX) * k) + 'px';
    b.style.top = Math.round(offY + (d.bounds.y - minY) * k) + 'px';
    b.style.width = Math.max(44, Math.round(d.bounds.width * k) - 4) + 'px';
    b.style.height = Math.max(34, Math.round(d.bounds.height * k) - 4) + 'px';
    const n = document.createElement('span');
    n.className = 'n';
    n.textContent = d.label.replace('Monitor ', '');
    b.append(icon('monitor', 20, 1.8), n);
    if (d.primary) { const st = document.createElement('span'); st.className = 'pri'; st.textContent = 'principal'; b.appendChild(st); }
    b.addEventListener('click', () => lay({ display: d.primary ? null : d.id }));
    return b;
  });
  wrap.replaceChildren(...nodes);
  const cur = list.find((d) => d.id === now) || list[0];
  $('monNote').textContent = `${cur.label}${cur.primary ? ' (principal)' : ''} · ${Math.round(cur.bounds.width * cur.scale)}×${Math.round(cur.bounds.height * cur.scale)}`
    + (list.length > 1 ? ` · ${list.length} monitores` : '');
}

// arredondamento: "general" (% do padrão) multiplica todos; cada nível pode ser fixado em px
const RADII = [
  { key: 'general', label: 'Geral', unit: '%', max: 200, def: () => 100 },
  { key: 'win', label: 'Janela e barra', unit: 'px', max: 48, def: () => 28, v: '--r-win' },
  { key: 'tile', label: 'Apps (célula)', unit: 'px', max: 40, def: () => 16, v: '--r-tile' },
  { key: 'ico', label: 'Ícones', unit: 'px', max: 40, def: () => Math.round((parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ico-radius')) || 14) * (state.settings.iconSize || 58) / 58), v: '--r-ico' },
  { key: 'badge', label: 'Badge e cabeçalho', unit: 'px', max: 26, def: () => 12, v: '--r-badge' },
  { key: 'menu', label: 'Menus e cartões', unit: 'px', max: 30, def: () => 16, v: '--r-menu' },
];
function applyRadius(s) {
  const r = s.radius || {}, root = document.documentElement;
  root.style.setProperty('--rk', String((r.general ?? 100) / 100));
  for (const d of RADII) if (d.v) { if (r[d.key] === undefined) root.style.removeProperty(d.v); else root.style.setProperty(d.v, r[d.key] + 'px'); }
  for (const d of RADII) {
    const row = document.querySelector(`#radiusRows [data-k="${d.key}"], #badgeRows [data-k="${d.key}"]`);
    if (!row) continue;
    const val = r[d.key] ?? d.def();
    row.querySelector('input').value = val;
    row.querySelector('output').textContent = val + d.unit;
    row.querySelector('.link').style.visibility = r[d.key] === undefined ? 'hidden' : 'visible';
  }
  // Acrílico/Mica: o canto da janela é desenhado pelo Windows, não pelo app (só Vidro e Menu lateral usam o raio da janela)
  const osCorner = false;
  const w = document.querySelector('#radiusRows [data-k="win"]');
  if (w) { w.classList.toggle('off', osCorner); w.querySelector('input').disabled = osCorner; w.querySelector('label').dataset.tip = osCorner ? 'Em Acrílico/Mica o canto da janela é do Windows. Use Vidro ou o Menu lateral.' : ''; }
}
function buildRadiusRows() {
  for (const d of RADII) {
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.k = d.key;
    row.innerHTML = '<label></label><div class="slider"><input type="range" min="0" step="1"><output></output><button class="link" data-tip="Voltar ao padrão">padrão</button></div>';
    row.querySelector('label').textContent = d.label;
    const inp = row.querySelector('input'), out = row.querySelector('output');
    inp.max = d.max;
    inp.addEventListener('input', () => {
      out.textContent = inp.value + d.unit;
      const root = document.documentElement;
      if (d.key === 'general') root.style.setProperty('--rk', String(inp.value / 100)); else root.style.setProperty(d.v, inp.value + 'px');
    });
    let t = 0;
    inp.addEventListener('input', () => { // na janela de configurações o menu lateral é OUTRA janela: envia enquanto arrasta
      if (!IS_SETTINGS_WINDOW) return;
      clearTimeout(t); t = setTimeout(() => save({ radius: { [d.key]: Number(inp.value) } }), 60);
    });
    inp.addEventListener('change', () => { clearTimeout(t); save({ radius: { [d.key]: Number(inp.value) } }); });
    row.querySelector('.link').addEventListener('click', () => save({ radius: { [d.key]: null } }));
    (d.key === 'badge' ? $('badgeRows') : $('radiusRows')).appendChild(row);
  }
}

// tamanho dos ícones e nomes: tudo vira variável CSS e a grade se reorganiza sozinha
function applyLayout(size, labels, fs = state.settings.fontScale || 1) {
  const root = document.documentElement;
  root.style.setProperty('--ico', size + 'px');
  const cico = Math.min(42, Math.max(26, Math.round(size * 0.62))); // ícone do menu compacto acompanha o slider
  root.style.setProperty('--cico', cico + 'px');
  root.style.setProperty('--cico-k', String(cico / 58));
  root.style.setProperty('--ico-k', String(size / 58));
  root.style.setProperty('--tile-w', (labels ? Math.max(size + 34, 100) : size + 26) + 'px');
  root.style.setProperty('--fs', String(fs));
  root.style.setProperty('--row-h', (size + (labels ? 27 + Math.round(29 * fs) : 20)) + 'px'); // nome do app: até 2 linhas
  document.body.classList.toggle('no-labels', !labels);
}

// Tamanho ideal do conteúdo: a largura depende do layout (solta / menu lateral / menu no topo) e a altura,
// do número de linhas de apps. As colunas são calculadas com a mesma regra do CSS (auto-fill).
const CONTENT_W = { float: 560, side: 392, top: 800 };
function contentWidth() {
  const L = nowLayout();
  if (L.mode !== 'dock') return CONTENT_W.float;
  return L.edge === 'top' ? CONTENT_W.top : CONTENT_W.side;
}
// ---- barra compacta (menu lateral): a altura/largura da barra ANIMA quando a quantidade de itens muda ----
// A janela é transparente e maior que a barra; por isso ela muda de tamanho de uma vez (invisível) e a própria barra
// faz a transição, saindo do tamanho atual para o novo (técnica FLIP).
let barSize = null; // tamanho da barra na última medição
let barAnim = 0;    // transição em andamento
const barWindow = (L, w, h) => (L.edge === 'top' ? [h + GUTTER, Math.max(w, 320)] : [Math.max(h, 340), w + GUTTER]);
const badgeArea = () => ((state.settings.badge && state.settings.badge.size) || 52) + 16; // área do badge = barra recolhida (ícone + 8 px de preenchimento de cada lado): só a altura cresce ao abrir
const BAR_T = 'width .32s cubic-bezier(.3, 1, .4, 1), height .32s cubic-bezier(.3, 1, .4, 1), padding .3s ease, gap .3s ease, border-radius .3s ease, background-color .3s ease, box-shadow .3s ease';
let pendingBadgeExpand = false; // o próximo ajuste da barra começa no badge (menu sob demanda abrindo)
function fitCompactBar(L) {
  const fromBadge = pendingBadgeExpand;
  pendingBadgeExpand = false;
  // tamanho de partida: o badge, o tamanho atual (se uma transição está no meio) ou a última medição
  const cur = fromBadge ? { w: badgeArea(), h: badgeArea() } : (barAnim ? { w: content.offsetWidth, h: content.offsetHeight } : barSize);
  content.style.transition = '';
  content.style.width = '';
  content.style.height = '';
  content.classList.remove('from-badge'); // para medir o tamanho natural com o preenchimento de verdade
  // mede a barra sem o limite de tamanho (o main reduz se não couber na tela); offset* ignora transformações
  content.style.maxWidth = 'none';
  content.style.maxHeight = 'none';
  const bw = content.offsetWidth, bh = content.offsetHeight;
  content.style.maxWidth = '';
  content.style.maxHeight = '';
  const token = ++barAnim;
  barSize = { w: bw, h: bh };
  const changed = cur && (Math.abs(cur.w - bw) > 2 || Math.abs(cur.h - bh) > 2);
  if (!changed || !animOn()) {
    barAnim = 0;
    window.taiga.resize(...barWindow(L, bw, bh), { instant: true });
    return;
  }
  // FLIP: começa no tamanho de partida (no badge: só o ícone, sem fundo)...
  if (fromBadge) content.classList.add('from-badge');
  content.style.width = cur.w + 'px';
  content.style.height = cur.h + 'px';
  window.taiga.resize(...barWindow(L, Math.max(cur.w, bw), Math.max(cur.h, bh)), { instant: true }); // janela já cabe nos dois
  void content.offsetWidth;
  // ...e vai até o tamanho natural: o ícone (cabeçalho) acompanha o topo da barra enquanto ela abre ao redor dele
  content.style.transition = BAR_T;
  content.classList.remove('from-badge');
  content.style.width = bw + 'px';
  content.style.height = bh + 'px';
  setTimeout(() => {
    if (token !== barAnim) return; // outra medição assumiu
    barAnim = 0;
    content.style.transition = '';
    content.style.width = '';
    content.style.height = '';
    window.taiga.resize(...barWindow(L, bw, bh), { instant: true }); // agora a janela encolhe até o tamanho final
  }, 360);
}

let fitRaf = 0, fitHold = 0;
let dragFolderId = null, badgeT = 0, badgeT2 = 0;
const GUTTER = 290; // espaço ao lado/abaixo da barra compacta, para popovers e dicas
function fitWindow() {
  if (IS_SETTINGS_WINDOW) return; // a janela de configurações tem tamanho fixo (definido pelo main)
  cancelAnimationFrame(fitRaf);
  fitRaf = requestAnimationFrame(() => {
    if (state.badge) { barSize = null; return; } // recolhido: o main mantém o tamanho do badge
    const L = nowLayout();
    if (document.body.classList.contains('compact')) { fitCompactBar(L); return; }
    barSize = null;
    const w = contentWidth();
    const css = getComputedStyle(document.documentElement);
    const tileW = parseFloat(css.getPropertyValue('--tile-w')) || 100;
    const rowH = parseFloat(css.getPropertyValue('--row-h')) || 114;
    const cols = Math.max(1, Math.floor((w - 44 + 4) / (tileW + 4)));
    const rows = Math.max(1, Math.ceil((state.apps.length + (state.recent ? 0 : 1)) / cols));
    const natural = 112 + rows * (rowH + 8); // barra + abas + linhas + respiro
    const min = settingsOpen() ? 640 : (pickerOpen() || welcomeOpen()) ? 560 : (L.mode === 'dock' ? 190 : 250);
    const target = Math.max(natural, min);
    // a janela anima o tamanho nativamente e o conteúdo chega com atraso: ao ENCOLHER, o painel ficaria maior que a
    // janela por alguns quadros (corte/pisca). Então o painel já assume a altura final e a janela só o alcança.
    const panel = $('panel');
    const final = Math.min(860, Math.max(300, target)); // o main limita a altura entre 300 e 860
    clearTimeout(fitHold);
    document.body.classList.add('fitting'); // sem barra de rolagem piscando enquanto a altura muda
    if (final + 4 < panel.offsetHeight && animOn()) {
      panel.style.height = final + 'px'; // o painel mede exatamente a altura pedida à janela
      $('panel').style.transition = 'none';
    } else if (final > panel.offsetHeight) panel.style.height = ''; // crescendo: o painel volta a acompanhar a janela
    fitHold = setTimeout(() => { $('panel').style.height = ''; $('panel').style.transition = ''; document.body.classList.remove('fitting'); }, 330);
    window.taiga.resize(target, w);
  });
}

function syncOpacity() {
  const s = state.settings;
  const def = parseFloat(getComputedStyle(panel).getPropertyValue('--alpha-base')) || 0.6;
  const v = s.opacity ?? def;
  $('opacity').value = Math.round(v * 100);
  $('opacity').disabled = s.material === 'none';
  $('opacityOut').textContent = Math.round(v * 100) + '%';
  $('opacityReset').style.visibility = s.opacity === null ? 'hidden' : 'visible';
}

async function save(patch) {
  applySettings(await window.taiga.setSettings(patch));
}

// ---- ícone do app (automático ou escolhido) ----
function buildAppIcons() {
  const wrap = $('appicons');
  const make = (id, label, sub) => {
    const b = document.createElement('button');
    b.className = 'icon-card';
    b.dataset.id = id;
    b.setAttribute('role', 'radio');
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = label;
    b.append(img, nm);
    if (sub) { const sb = document.createElement('span'); sb.className = 'sub'; sb.textContent = sub; b.appendChild(sb); }
    b.addEventListener('click', () => save({ appIcon: id }));
    return b;
  };
  wrap.appendChild(make('auto', 'Automático', 'segue o tema'));
  for (const ic of state.appIcons || []) { const b = make(ic.id, ic.name); b.querySelector('img').src = `assets/icons/${ic.id}.png`; wrap.appendChild(b); }
}

function syncAppIcons(s) {
  const auto = document.querySelector('#appicons .icon-card[data-id="auto"] img');
  if (auto) auto.src = `assets/icons/${THEME_ICON[s.theme] || 'taiga'}.png`; // o automático mostra o que o TEMA escolheria
  const cur = s.appIcon || 'auto';
  document.querySelectorAll('#appicons .icon-card').forEach((b) => {
    const sel = b.dataset.id === cur;
    b.classList.toggle('sel', sel);
    b.setAttribute('aria-checked', String(sel));
  });
}

function buildSettings() {
  const wrap = $('themes');
  for (const t of THEMES) {
    const b = document.createElement('button');
    b.className = 'theme';
    b.dataset.id = t.id;
    b.setAttribute('role', 'radio');
    const sw = document.createElement('div');
    sw.className = 'sw';
    sw.style.background = t.bg;
    for (const c of t.dots) { const i = document.createElement('i'); i.style.background = c; sw.appendChild(i); }
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = t.name;
    const swap = document.createElement('span');
    swap.className = 'swap';
    swap.setAttribute('role', 'button');
    swap.dataset.tip = 'Inverter cores: a secundária vira a primária';
    swap.append(icon('arrow-left-right', 13, 2.2));
    swap.addEventListener('click', (e) => { e.stopPropagation(); save({ theme: t.id, themeSwap: { [t.id]: !(state.settings.themeSwap || {})[t.id] } }); });
    const ft = document.createElement('div'); // rodapé do card: nome do tema + botão de inverter
    ft.className = 'ft';
    ft.append(nm, swap);
    b.append(sw, ft);
    b.addEventListener('click', () => save({ theme: t.id }));
    wrap.appendChild(b);
  }
  for (const f of FONTS) {
    const b = document.createElement('button');
    b.className = 'font-opt';
    b.dataset.id = f.id;
    b.setAttribute('role', 'radio');
    b.style.fontFamily = f.family;
    b.innerHTML = '<span class="fn"></span><span class="fs">Hello, World! 123</span>';
    b.querySelector('.fn').textContent = f.name;
    b.addEventListener('click', () => save({ font: f.id }));
    $('fonts').appendChild(b);
  }
  document.querySelectorAll('#material button').forEach((b) => b.addEventListener('click', () => save({ material: b.dataset.v })));
  $('opacity').addEventListener('input', (e) => {
    const v = Number(e.target.value) / 100;
    document.documentElement.style.setProperty('--alpha', String(v)); // prévia imediata
    $('opacityOut').textContent = e.target.value + '%';
  });
  $('opacity').addEventListener('change', (e) => save({ opacity: Number(e.target.value) / 100 }));
  $('opacityReset').addEventListener('click', () => save({ opacity: null }));
  $('fontScale').addEventListener('input', (e) => { // prévia ao vivo enquanto arrasta
    const v = Number(e.target.value) / 100;
    applyLayout(state.settings.iconSize, state.settings.showLabels, v);
    $('fontScaleOut').textContent = e.target.value + '%';
    fitWindow();
  });
  $('fontScale').addEventListener('change', (e) => save({ fontScale: Number(e.target.value) / 100 }).then(fitWindow));
  $('fontScaleReset').addEventListener('click', () => save({ fontScale: 1 }).then(fitWindow));
  $('iconSize').addEventListener('input', (e) => { // prévia ao vivo enquanto arrasta
    const v = Number(e.target.value);
    applyLayout(v, state.settings.showLabels);
    $('iconSizeOut').textContent = v + 'px';
    fitWindow();
  });
  $('iconSize').addEventListener('change', (e) => save({ iconSize: Number(e.target.value) }));
  $('iconSizeReset').addEventListener('click', () => save({ iconSize: 58 }).then(fitWindow));
  const badgeSave = (patch) => save({ badge: patch }).then(() => { if (state.badge) refresh(); });
  $('badgeSize').addEventListener('input', (e) => { // prévia ao vivo (o menu lateral é outra janela: envia enquanto arrasta)
    $('badgeSizeOut').textContent = e.target.value + 'px';
    document.documentElement.style.setProperty('--bsize', e.target.value + 'px');
    if (IS_SETTINGS_WINDOW) { clearTimeout(badgeT); badgeT = setTimeout(() => badgeSave({ size: Number(e.target.value) }), 60); }
  });
  $('badgeSize').addEventListener('change', (e) => { clearTimeout(badgeT); badgeSave({ size: Number(e.target.value) }); });
  $('badgeSizeReset').addEventListener('click', () => badgeSave({ size: 52 }));
  $('badgeOpacity').addEventListener('input', (e) => {
    $('badgeOpacityOut').textContent = e.target.value + '%';
    document.documentElement.style.setProperty('--badge-op', String(e.target.value / 100));
    if (IS_SETTINGS_WINDOW) { clearTimeout(badgeT2); badgeT2 = setTimeout(() => badgeSave({ opacity: Number(e.target.value) }), 60); }
  });
  $('badgeOpacity').addEventListener('change', (e) => { clearTimeout(badgeT2); badgeSave({ opacity: Number(e.target.value) }); });
  $('badgeOpacityReset').addEventListener('click', () => badgeSave({ opacity: 100 }));
  $('iconBg').addEventListener('change', (e) => save({ iconBg: e.target.checked }));
  $('labels').addEventListener('change', (e) => save({ showLabels: e.target.checked }).then(fitWindow));
  for (const [id, key] of [['lmode', 'mode'], ['ledge', 'edge'], ['lalign', 'align'], ['lvis', 'visibility']]) {
    document.querySelectorAll(`#${id} button`).forEach((b) => b.addEventListener('click', () => lay({ [key]: b.dataset.v })));
  }
  $('openPicker').append(icon('store', 14), document.createTextNode('Escolher app…'));
  $('openPicker').addEventListener('click', openPicker);
  $('blur').addEventListener('change', (e) => save({ closeOnBlur: e.target.checked }));
  buildRadiusRows();
  buildAppIcons();
  $('iconShortcuts').addEventListener('change', (e) => save({ iconShortcuts: e.target.checked }));
  $('animations').addEventListener('change', (e) => save({ animations: e.target.checked }));
  $('remember').addEventListener('change', (e) => save({ rememberPosition: e.target.checked }));
  $('login').addEventListener('change', (e) => save({ launchAtLogin: e.target.checked }));
  document.querySelectorAll('#snav button').forEach((b) => b.addEventListener('click', () => selectSection(b.dataset.s)));
  selectSection(state.uiSection || 'theme', false);
  $('center').addEventListener('click', () => { window.taiga.center(); toast('Janela centralizada'); });
}

// ---- seções das configurações ----
let curSection = 'theme';
function selectSection(id, notify = true) {
  if (id === 'icons') id = 'layout'; // a antiga seção Ícones agora faz parte de Layout
  if (!document.querySelector(`.spane[data-s="${id}"]`)) id = 'theme';
  curSection = id;
  document.querySelectorAll('#snav button').forEach((b) => {
    const sel = b.dataset.s === id;
    b.classList.toggle('sel', sel);
    b.setAttribute('aria-selected', String(sel));
    if (sel) delete b.dataset.tip; else b.dataset.tip = b.querySelector('.label').textContent; // inativas: só o ícone + dica
  });
  document.querySelectorAll('.spane').forEach((p) => p.classList.toggle('active', p.dataset.s === id));
  $('sbody').scrollTop = 0;
  if (id === 'theme') syncOpacity();
  if (id === 'layout') requestAnimationFrame(buildMonitors);
  if (notify) window.taiga.setSection(id);
}

// parte visual: abre/fecha o painel (não mexe na janela)
function paintSettings(open) {
  hidePopover();
  hideTip();
  settingsEl.classList.toggle('open', open);
  settingsEl.setAttribute('aria-hidden', String(!open));
  settingsEl.inert = !open;
  $('gear').setAttribute('aria-pressed', String(open));
  if (open) syncOpacity();
}

// Abrir as configurações põe a janela no modo "solta" (precisa de espaço); ao fechar ela volta ao layout escolhido.
// Quem decide é o main (sessão de configurações); aqui só pedimos e redesenhamos com o layout em uso.
async function setSettingsOpen(open) {
  if (IS_SETTINGS_WINDOW) { if (!open) await window.taiga.closeSettings(); return; }
  if (storedDock()) { await window.taiga.settingsSession(open, curSection); return; } // menu lateral: janela própria
  if (open && pickerOpen()) closePicker();
  paintSettings(open);
  await window.taiga.settingsSession(open, curSection);
  await refresh();
}
const settingsOpen = () => settingsEl.classList.contains('open');
// configurações abertas? (no menu lateral é uma janela à parte)
const settingsIsOpen = () => (IS_SETTINGS_WINDOW ? true : storedDock() ? !!state.settingsWindowOpen : settingsOpen());

darkQuery.addEventListener('change', () => { if (state.settings.theme === 'system') applySettings(state.settings); });

// ---------- barra superior ----------
$('gear').addEventListener('click', () => setSettingsOpen(!settingsIsOpen()));
$('pin').addEventListener('click', () => save({ pinned: !state.settings.pinned }));


// ---------- menu lateral sob demanda: badge <-> menu ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const onDemandOpen = () => nowLayout().mode === 'dock' && nowLayout().visibility === 'ondemand' && !state.badge;
let badgeTimer;
let collapseTimer;
$('badge').addEventListener('mouseenter', () => { clearTimeout(badgeTimer); badgeTimer = setTimeout(() => window.taiga.expand(false), 140); });
$('badge').addEventListener('mouseleave', () => clearTimeout(badgeTimer));
$('dockhead').addEventListener('click', () => { if (onDemandOpen()) collapseNow(); });
$('badge').addEventListener('click', () => { clearTimeout(badgeTimer); window.taiga.expand(true); });

// não recolhe enquanto o usuário está no meio de algo
const collapseBlocked = () => state.settings.pinned || settingsOpen() || !!state.settingsWindowOpen || pickerOpen() || popEl.classList.contains('show') || dragIndex >= 0 || !!document.querySelector('.name-edit, .tab input');
// a barra encolhe até virar o badge (só o ícone), no mesmo lugar; depois a janela encolhe e o badge assume
async function shrinkToBadge() {
  const w = content.offsetWidth, h = content.offsetHeight;
  ++barAnim; // cancela qualquer transição de tamanho em andamento
  content.style.transition = '';
  content.style.width = w + 'px';
  content.style.height = h + 'px';
  void content.offsetWidth;
  content.style.transition = BAR_T;
  content.classList.add('from-badge');
  content.style.width = badgeArea() + 'px';
  content.style.height = badgeArea() + 'px';
  await sleep(350);
}
async function collapseNow() {
  clearTimeout(collapseTimer);
  if (animOn()) {
    if (document.body.classList.contains('compact')) await shrinkToBadge();
    else { content.classList.add('leaving'); await sleep(150); }
  }
  await window.taiga.collapse();
}
content.addEventListener('mouseenter', () => clearTimeout(collapseTimer));
content.addEventListener('mouseleave', () => {
  if (!onDemandOpen()) return;
  clearTimeout(collapseTimer);
  collapseTimer = setTimeout(() => { if (onDemandOpen() && !collapseBlocked()) collapseNow(); }, 650);
});
// "fechar" no modo sob demanda apenas recolhe para o badge
const closeWindow = () => (IS_SETTINGS_WINDOW ? window.taiga.closeSettings() : onDemandOpen() ? collapseNow() : window.taiga.hide());
$('close').addEventListener('click', closeWindow);

// reflexo do Liquid Glass seguindo o mouse
let rafMove = 0;
panel.addEventListener('mousemove', (e) => {
  if (rafMove) return;
  rafMove = requestAnimationFrame(() => {
    rafMove = 0;
    panel.style.setProperty('--mx', e.clientX + 'px');
    panel.style.setProperty('--my', e.clientY + 'px');
  });
});

// ---------- abas (pastas): inativas só com ícone, a ativa mostra nome e contagem ----------
// As abas NÃO são recriadas a cada troca: os mesmos elementos só mudam de classe, assim a
// transição CSS (o "badge" expandindo e o anterior recolhendo) acontece de verdade.
function tabButton(folder) {
  const b = document.createElement('button');
  b.dataset.id = folder.id;
  b.append(icon(folder.icon || 'folder', 15));
  b.dataset.icon = folder.icon || 'folder';
  b.insertAdjacentHTML('beforeend', '<span class="lw"><span class="label"></span></span><span class="cw"><span class="count"></span></span>');
  b._f = folder; // sempre a versão mais recente (updateTab troca)

  b.addEventListener('click', async () => {
    const id = b._f.id;
    if (id === state.active) return;
    state.active = id; // atualização imediata: a animação começa no mesmo instante do clique
    syncTabs();
    await window.taiga.selectFolder(id);
    refresh({ animate: true });
  });
  b.addEventListener('dblclick', () => { if (!b._f.special) startRename(b._f.id); });
  b.addEventListener('contextmenu', (e) => { e.preventDefault(); openFolderPopover(b, b._f); });

  // arrastar a aba reordena as pastas (Recentes fica fixa em primeiro)
  b.draggable = !folder.special;
  b.addEventListener('dragstart', (e) => {
    if (b._f.special) { e.preventDefault(); return; }
    dragFolderId = b._f.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', 'taiga-folder');
    requestAnimationFrame(() => b.classList.add('dragging'));
  });
  b.addEventListener('dragend', () => { dragFolderId = null; tabsEl.querySelectorAll('.tab').forEach((t) => t.classList.remove('dragging', 'drop-before', 'drop-after')); });
  const dropSide = (e) => {
    const r = b.getBoundingClientRect();
    const vertical = document.body.classList.contains('compact') && nowLayout().edge !== 'top';
    return (vertical ? e.clientY < r.top + r.height / 2 : e.clientX < r.left + r.width / 2) ? 'before' : 'after';
  };
  b.addEventListener('dragover', (e) => {
    if (!dragFolderId || b._f.special || b._f.id === dragFolderId) return;
    e.preventDefault();
    const side = dropSide(e);
    b.classList.toggle('drop-before', side === 'before');
    b.classList.toggle('drop-after', side === 'after');
  });
  b.addEventListener('dragleave', () => b.classList.remove('drop-before', 'drop-after'));
  b.addEventListener('drop', async (e) => {
    if (!dragFolderId || b._f.special || b._f.id === dragFolderId) return;
    e.preventDefault();
    e.stopPropagation();
    const side = dropSide(e), id = dragFolderId;
    dragFolderId = null;
    b.classList.remove('drop-before', 'drop-after');
    const from = state.folders.findIndex((f) => f.id === id);
    let to = state.folders.findIndex((f) => f.id === b._f.id) + (side === 'after' ? 1 : 0);
    if (from < to) to--; // tirar o item de lugar desloca os seguintes
    if (await window.taiga.reorderFolder(id, to)) refresh();
  });

  // soltar um app sobre a aba move o app para essa pasta
  b.addEventListener('dragover', (e) => { if (dragAppId && !b._f.special && b._f.id !== state.active) { e.preventDefault(); b.classList.add('over'); } });
  b.addEventListener('dragleave', () => b.classList.remove('over'));
  b.addEventListener('drop', async (e) => {
    if (!dragAppId || b._f.special) return;
    e.preventDefault();
    e.stopPropagation();
    const id = dragAppId;
    dragAppId = null;
    dragIndex = -1;
    const dest = await window.taiga.moveApp(id, b._f.id);
    if (dest) toast(`Movido para "${dest}"`);
    refresh();
  });
  updateTab(b, folder);
  return b;
}

function updateTab(b, folder) {
  b._f = folder;
  const active = folder.id === state.active;
  b.className = 'tab' + (active ? ' active' : '') + (b.classList.contains('pop') ? ' pop' : '');
  const label = b.querySelector('.label');
  if (!label.querySelector('input')) label.textContent = folder.name; // não atrapalha uma edição em andamento
  b.querySelector('.count').textContent = folder.count;
  if ((folder.icon || 'folder') !== b.dataset.icon) {
    b.dataset.icon = folder.icon || 'folder';
    b.querySelector('svg').replaceWith(icon(b.dataset.icon, 15));
  }
  if (active) delete b.dataset.tip; else b.dataset.tip = `${folder.name} · ${folder.count}`;
}

// reconcilia as abas existentes (por id) em vez de recriar; só mexe na ordem quando precisa
function syncTabs() {
  const existing = new Map([...tabsEl.querySelectorAll('.tab[data-id]')].map((t) => [t.dataset.id, t]));
  const order = state.folders.map((f) => {
    const cur = existing.get(f.id);
    existing.delete(f.id);
    if (cur) { updateTab(cur, f); return cur; }
    const fresh = tabButton(f);
    if (f.id === popFolderId) fresh.classList.add('pop');
    return fresh;
  });
  existing.forEach((t) => t.remove());
  order.push(tabsEl.querySelector('.tab.plus') || plusTab());
  let ref = tabsEl.firstElementChild;
  for (const el of order) { if (el === ref) ref = ref.nextElementSibling; else tabsEl.insertBefore(el, ref); }
  revealActiveTab();
}

function plusTab() {
  const b = document.createElement('button');
  b.className = 'tab plus';
  b.dataset.tip = 'Nova pasta';
  b.setAttribute('aria-label', 'Nova pasta');
  b.append(icon('folder-plus-corner', 16, 2)); // adicionar pasta
  b.addEventListener('click', async () => {
    const id = await window.taiga.createFolder();
    popFolderId = id;
    await refresh({ animate: true });
    popFolderId = null;
    setTimeout(() => startRename(id), animOn() ? 260 : 0);
  });
  return b;
}

$('tabs').parentElement.addEventListener('wheel', (e) => { // barra horizontal: a roda rola as pastas para o lado
  const h = $('tabs').parentElement;
  if (document.body.classList.contains('compact') && nowLayout().edge === 'top' && e.deltaY && h.scrollWidth > h.clientWidth) { h.scrollLeft += e.deltaY; e.preventDefault(); }
}, { passive: false });
grid.addEventListener('wheel', (e) => { // barra horizontal: a roda rola para o lado
  if (document.body.classList.contains('compact') && state.settings.layout.edge === 'top' && e.deltaY) { grid.scrollLeft += e.deltaY; e.preventDefault(); }
}, { passive: false });
tabsEl.addEventListener('wheel', (e) => {
  // lista de pastas na horizontal (janela solta): a roda rola para o lado. No menu lateral vertical a rolagem é a normal.
  const verticalBar = document.body.classList.contains('compact') && nowLayout().edge !== 'top';
  if (e.deltaY && !verticalBar && tabsEl.scrollWidth > tabsEl.clientWidth) { tabsEl.scrollLeft += e.deltaY; e.preventDefault(); }
}, { passive: false });

// rola só a lista de abas (scrollIntoView rolaria também o painel e empurraria o cabeçalho para fora)
function revealActiveTab() {
  const el = tabsEl.querySelector('.tab.active');
  if (!el) return;
  const left = el.offsetLeft - (tabsEl.clientWidth - el.offsetWidth) / 2;
  tabsEl.scrollTo({ left: Math.max(0, left), behavior: animOn() ? 'smooth' : 'auto' });
}

async function startRename(id) {
  const f = state.folders.find((x) => x.id === id);
  if (!f || f.special) return;
  if (isCompact()) { // barra só de ícones: não há rótulo para editar, usa o popover
    const tab = tabsEl.querySelector(`.tab[data-id="${id}"]`);
    if (tab) openRenamePopover(tab, f.name, 24, (v) => window.taiga.renameFolder(id, v));
    return;
  }
  if (id !== state.active) { await window.taiga.selectFolder(id); await refresh(); }
  const tab = tabsEl.querySelector(`.tab[data-id="${id}"]`);
  if (!tab) return;
  hideTip();
  const label = tab.querySelector('.label');
  const old = label.textContent;
  const input = document.createElement('input');
  input.value = old;
  input.maxLength = 24;
  input.spellcheck = false;
  label.replaceChildren(input);
  input.focus({ preventScroll: true });
  input.select();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    let name = old;
    if (save && input.value.trim() && input.value.trim() !== old) name = (await window.taiga.renameFolder(id, input.value)) || old;
    label.textContent = name; // tira o <input>: updateTab não mexe no rótulo enquanto há edição
    refresh();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('click', (e) => e.stopPropagation());
}

// ---------- renomear app (popover ou F2) ----------
function startRenameApp(id) {
  const t = grid.querySelector(`.tile[data-id="${id}"]`);
  if (!t) return;
  if (isCompact()) {
    const a = state.apps.find((x) => x.id === id);
    if (a) openRenamePopover(t, a.name, 40, (v) => window.taiga.renameApp(id, v));
    return;
  }
  hidePopover();
  const nameEl = t.querySelector('.name');
  const old = nameEl.textContent;
  t.draggable = false;
  t.classList.add('renaming');
  const input = document.createElement('input');
  input.className = 'name-edit';
  input.value = old;
  input.maxLength = 40;
  input.spellcheck = false;
  nameEl.replaceChildren(input);
  input.focus({ preventScroll: true });
  input.select();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    if (save && input.value.trim() && input.value.trim() !== old) await window.taiga.renameApp(id, input.value);
    await refresh();
    grid.querySelector(`.tile[data-id="${id}"]`)?.focus({ preventScroll: true });
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('mousedown', (e) => e.stopPropagation());
}

// ---------- ícones dos apps ----------
function tile(app, index) {
  const b = document.createElement('div');
  b.className = 'tile' + (app.missing ? ' missing' : '');
  b.dataset.id = app.id;
  b.tabIndex = 0;
  b.setAttribute('role', 'button');
  b.setAttribute('aria-label', app.name);
  b.style.setProperty('--i', index);
  b.draggable = !state.recent; // Recentes é ordenada por uso, não se reordena

  const ico = document.createElement('div');
  ico.className = 'ico';
  if (app.icon) {
    const img = document.createElement('img');
    img.src = app.icon;
    img.alt = '';
    ico.appendChild(img);
  } else {
    ico.classList.add('letter');
    ico.style.background = `linear-gradient(145deg, hsl(${hue(app.name)} 55% 48%), hsl(${(hue(app.name) + 40) % 360} 55% 34%))`;
    ico.textContent = app.name.trim().slice(0, 1).toUpperCase();
  }
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = app.name;
  b.append(ico, name);
  if (app.missing) b.dataset.tip = 'Arquivo não encontrado: o programa foi movido ou desinstalado';

  b.addEventListener('click', () => launch(app.id));
  b.addEventListener('keydown', (e) => {
    if (e.target !== b) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); launch(app.id); }
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); openAppPopover(b, app); }
  });

  // As ações NÃO abrem ao passar o mouse no ícone inteiro: aparece um botão ⋯ no canto do ícone e só ao passar o mouse
  // nele (ou clicar) o popover abre. Botão direito e a tecla Menu também abrem.
  const more = document.createElement('button');
  more.className = 'more';
  more.tabIndex = -1;
  more.setAttribute('aria-label', `Opções de ${app.name}`);
  more.append(icon('ellipsis', 14, 2.4));
  ico.appendChild(more);
  more.addEventListener('mouseenter', () => {
    clearTimeout(popTimer);
    if (dragIndex >= 0 || b.classList.contains('renaming') || settingsOpen()) return;
    popTimer = setTimeout(() => openAppPopover(b, app), popAnchor === b ? 0 : 140);
  });
  more.addEventListener('mouseleave', scheduleHidePopover);
  more.addEventListener('click', (e) => { e.stopPropagation(); clearTimeout(popTimer); openAppPopover(b, app); });
  b.addEventListener('mouseenter', () => clearTimeout(popTimer));
  b.addEventListener('mouseleave', scheduleHidePopover);
  b.addEventListener('contextmenu', (e) => { e.preventDefault(); openAppPopover(b, app); });

  b.addEventListener('dragstart', (e) => {
    hidePopover();
    dragIndex = index;
    dragAppId = app.id;
    e.dataTransfer.setData('text/x-taiga', app.id);
    e.dataTransfer.effectAllowed = 'move';
    requestAnimationFrame(() => b.classList.add('dragging'));
  });
  b.addEventListener('dragend', () => { dragIndex = -1; dragAppId = null; render(); });
  b.addEventListener('dragover', (e) => { if (dragIndex >= 0) { e.preventDefault(); b.classList.add('over'); } });
  b.addEventListener('dragleave', () => b.classList.remove('over'));
  b.addEventListener('drop', async (e) => {
    if (dragIndex < 0) return;
    e.preventDefault();
    e.stopPropagation();
    const from = dragIndex;
    dragIndex = -1;
    dragAppId = null;
    await window.taiga.reorder(from, index);
    refresh();
  });
  return b;
}

// ---------- seletor de apps instalados (Microsoft Store, PWA e programas do Windows) ----------
const KIND_LABEL = { store: 'Store', pwa: 'PWA', desktop: 'Windows', shortcut: 'Atalho', exe: 'Executável' };
const pk = { list: [], selected: new Map(), filter: 'all', q: '', io: null };

function openPicker() {
  if (settingsOpen()) setSettingsOpen(false);
  hidePopover();
  pk.selected.clear();
  pk.q = '';
  $('pkSearch').value = '';
  pickerEl.classList.add('open');
  pickerEl.setAttribute('aria-hidden', 'false');
  pickerEl.inert = false;
  syncCompact();
  fitWindow();
  const msg = document.createElement('div');
  msg.className = 'pk-msg';
  msg.append(icon('loader', 22), document.createTextNode('Procurando apps, atalhos e executáveis…'));
  msg.querySelector('svg').classList.add('spin');
  $('pkList').replaceChildren(msg);
  updatePickerFooter();
  window.taiga.listInstalled(false).then((r) => {
    pk.list = r.list;
    $('pkWhere').textContent = `Os escolhidos entram na pasta "${r.folder}"`;
    renderPicker();
  });
  setTimeout(() => $('pkSearch').focus({ preventScroll: true }), 120);
}

function closePicker() {
  pickerEl.classList.remove('open');
  pickerEl.setAttribute('aria-hidden', 'true');
  pickerEl.inert = true;
  syncCompact();
  fitWindow();
}

function updatePickerFooter() {
  const n = pk.selected.size;
  $('pkCount').textContent = n ? `${n} selecionado(s)` : 'Clique nos apps para selecionar';
  $('pkAdd').disabled = n === 0;
  $('pkAdd').textContent = n ? `Adicionar (${n})` : 'Adicionar';
}

function pickerRow(x) {
  const row = document.createElement('div');
  row.className = 'pk-row' + (x.added ? ' added' : '') + (pk.selected.has(x.id) ? ' sel' : '');
  row.tabIndex = 0;
  row.setAttribute('role', 'option');
  const ico = document.createElement('div');
  ico.className = 'pk-ico';
  ico.dataset.id = x.id;
  ico.style.background = `linear-gradient(145deg, hsl(${hue(x.name)} 50% 46%), hsl(${(hue(x.name) + 40) % 360} 50% 32%))`;
  ico.textContent = x.name.trim().slice(0, 1).toUpperCase(); // vira o ícone real assim que carregar
  const name = document.createElement('span');
  name.className = 'pk-name';
  name.textContent = x.name;
  const badge = document.createElement('span');
  badge.className = 'pk-badge ' + x.kind;
  badge.textContent = x.added ? 'Já adicionado' : KIND_LABEL[x.kind];
  const check = document.createElement('span');
  check.className = 'pk-check';
  check.append(icon('check', 12, 3));
  row.append(ico, name, badge, check);
  const toggle = () => {
    if (x.added) return;
    if (pk.selected.has(x.id)) pk.selected.delete(x.id); else pk.selected.set(x.id, x);
    row.classList.toggle('sel', pk.selected.has(x.id));
    updatePickerFooter();
  };
  row.addEventListener('click', toggle);
  row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  return row;
}

function renderPicker() {
  const q = pk.q.trim().toLowerCase();
  // "Todos" esconde os .exe soltos (são muitos e a maioria é auxiliar); eles aparecem em "Executáveis" ou ao buscar pelo nome
  const rows = pk.list.filter((x) => (pk.filter === 'all' ? (q || x.kind !== 'exe') : x.kind === pk.filter) && (!q || x.name.toLowerCase().includes(q)));
  syncSeg('pkFilter', pk.filter);
  if (!rows.length) {
    const msg = document.createElement('div');
    msg.className = 'pk-msg';
    msg.append(icon('package-search', 30, 1.5), document.createTextNode(pk.list.length ? 'Nenhum app encontrado com esse filtro.' : 'Não consegui listar os apps instalados.'));
    $('pkList').replaceChildren(msg);
    return;
  }
  $('pkList').replaceChildren(...rows.map(pickerRow));
  // os ícones são carregados só quando a linha aparece na tela (a lista tem dezenas de apps)
  pk.io?.disconnect();
  pk.io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const el = en.target;
      pk.io.unobserve(el);
      window.taiga.installedIcon(el.dataset.id).then((url) => {
        if (!url) return;
        const img = document.createElement('img');
        img.className = 'pk-ico';
        img.alt = '';
        img.src = url;
        el.replaceWith(img);
      });
    }
  }, { root: $('pkList'), rootMargin: '120px' });
  $('pkList').querySelectorAll('.pk-ico').forEach((el) => pk.io.observe(el));
}

$('pkSearch').addEventListener('input', (e) => { pk.q = e.target.value; renderPicker(); });
document.querySelectorAll('#pkFilter button').forEach((b) => b.addEventListener('click', () => { pk.filter = b.dataset.v; renderPicker(); }));
$('pkClose').addEventListener('click', closePicker);
$('pkBrowse').append(icon('folder-open', 14), document.createTextNode('Procurar…'));
$('pkBrowse').addEventListener('click', async () => { // plano B: explorador de arquivos nativo
  const n = await window.taiga.pick();
  if (!n) return;
  closePicker();
  toast(`${n} adicionado(s)`);
  refresh({ animate: true });
});
$('pkAdd').addEventListener('click', async () => {
  const items = [...pk.selected.values()].map(({ id, name }) => ({ id, name }));
  if (!items.length) return;
  const r = await window.taiga.addInstalled(items);
  closePicker();
  toast(r.added ? `${r.added} app(s) adicionado(s) em "${r.folder}"` : 'Esses apps já estavam adicionados');
  refresh({ animate: true });
});

// ---------- guia de boas-vindas (primeiro acesso): cria as primeiras pastas e adiciona um app ----------
const SUGGESTED = [['Browsers', 'globe'], ['Chat', 'messages-square'], ['Mail', 'mail'], ['IAs', 'sparkles'], ['IDEs', 'code-xml'], ['Database', 'database'], ['CyberSec', 'shield-exclamation-point']];
const wl = { sel: new Map(), cards: new Map(), done: false, folderName: '' };
function wlStep(n) {
  welcomeEl.querySelectorAll('.wl-step').forEach((el) => el.classList.toggle('on', Number(el.dataset.step) === n));
}
function wlCard(name, icn) {
  const b = document.createElement('button');
  b.className = 'wl-folder';
  b.setAttribute('aria-pressed', 'false');
  const tick = document.createElement('span');
  tick.className = 'tick';
  tick.append(icon('check', 10, 3.5));
  const lab = document.createElement('span');
  lab.textContent = name;
  b.append(icon(icn, 24, 1.8), lab, tick);
  b.addEventListener('click', () => {
    if (wl.sel.has(name)) wl.sel.delete(name); else wl.sel.set(name, icn);
    b.classList.toggle('sel', wl.sel.has(name));
    b.setAttribute('aria-pressed', String(wl.sel.has(name)));
    $('wlFolderNext').disabled = wl.sel.size === 0;
  });
  wl.cards.set(name, b);
  return b;
}
function openWelcome() {
  $('wlLogo').src = $('headIcon').getAttribute('src');
  if (!$('wlFolders').children.length) $('wlFolders').append(...SUGGESTED.map(([n, i]) => wlCard(n, i)));
  welcomeEl.classList.add('open');
  welcomeEl.setAttribute('aria-hidden', 'false');
  welcomeEl.inert = false;
  document.body.classList.add('welcoming');
  wlStep(1);
  fitWindow();
}
function closeWelcome() {
  wl.done = true;
  welcomeEl.classList.remove('open');
  welcomeEl.setAttribute('aria-hidden', 'true');
  welcomeEl.inert = true;
  document.body.classList.remove('welcoming');
  fitWindow();
  refresh({ animate: true });
}
function updateWelcomeAdded() {
  const n = state.apps.length;
  $('wlAdded').textContent = n ? `${n} app(s) na pasta "${wl.folderName}". Dá para adicionar mais a qualquer momento pelo botão + da pasta.` : '';
  $('wlDone').textContent = n ? 'Concluir' : 'Pular';
}
$('wlStart').addEventListener('click', () => { wlStep(2); setTimeout(() => $('wlCustom').focus({ preventScroll: true }), 80); });
$('wlCustomAdd').addEventListener('click', () => {
  const name = $('wlCustom').value.trim().slice(0, 24);
  if (!name) return;
  $('wlCustom').value = '';
  let card = wl.cards.get(name);
  if (!card) { card = wlCard(name, 'folder'); $('wlFolders').appendChild(card); }
  if (!wl.sel.has(name)) card.click();
});
$('wlCustom').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('wlCustomAdd').click(); } });
$('wlSkip').addEventListener('click', async () => { await window.taiga.onboardingSkip(); closeWelcome(); });
$('wlFolderNext').addEventListener('click', async () => {
  const list = [...wl.sel].map(([name, icn]) => ({ name, icon: icn }));
  if (!list.length) return;
  wl.folderName = list[0].name;
  await window.taiga.onboardingFolders(list); // as pastas passam a existir já aqui; a primeira fica aberta
  await refresh();
  $('wlFolderName').textContent = wl.folderName;
  updateWelcomeAdded();
  wlStep(3);
});
$('wlPick').append(icon('store', 16), document.createTextNode('Escolher apps…'));
$('wlPick').addEventListener('click', () => openPicker());
$('wlDone').addEventListener('click', closeWelcome);

function addTile(index) {
  const b = document.createElement('div');
  b.className = 'tile add';
  b.tabIndex = 0;
  b.setAttribute('role', 'button');
  b.setAttribute('aria-label', 'Adicionar aplicativo');
  b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); } });
  b.style.setProperty('--i', index);
  b.innerHTML = '<div class="ico"></div><span class="name">Adicionar</span>';
  b.querySelector('.ico').appendChild(icon('plus', 24, 1.6)); // o tamanho real vem do CSS (acompanha o slider de ícones)
  b.addEventListener('click', () => { hidePopover(); openPicker(); }); // um único seletor: apps instalados, atalhos e executáveis
  return b;
}

function render(animate = false) {
  hidePopover();
  hideTip();
  syncTabs();
  const tiles = state.apps.map(tile);
  if (!state.recent) tiles.push(addTile(state.apps.length));
  else if (!state.apps.length) tiles.push(emptyRecent());
  if (animate && animOn()) {
    tiles.forEach((t) => t.classList.add('in'));
    setTimeout(() => tiles.forEach((t) => t.classList.remove('in')), 450 + tiles.length * 32);
  }
  grid.replaceChildren(...tiles);
  fitWindow();
}

async function refresh({ animate = false } = {}) {
  const s = await window.taiga.state();
  state = s;
  applySettings(s.settings);
  document.body.classList.toggle('clear', !!s.windowClear);
  document.documentElement.style.setProperty('--m', (s.margin || 0) + 'px');
  document.body.classList.toggle('badge', !!s.badge);
  if (s.badge) { content.classList.remove('leaving', 'enter', 'from-badge'); content.removeAttribute('style'); }
  syncCompact();
  if (IS_SETTINGS_WINDOW) { // janela de configurações: sempre no formato "janela", em vidro, com margem própria
    document.body.classList.remove('badge', 'compact', 'dockgrid');
    document.body.classList.add('clear');
    document.documentElement.style.setProperty('--m', '18px');
  } else if (storedDock()) {
    $('gear').setAttribute('aria-pressed', String(!!s.settingsWindowOpen));
  }
  buildMonitors();
  if (!IS_SETTINGS_WINDOW && s.onboarding && !welcomeOpen() && !wl.done) openWelcome();
  if (welcomeOpen()) updateWelcomeAdded();
  $('version').textContent = 'v' + s.version;
  render(animate);
  return state;
}

async function launch(id) {
  const err = await window.taiga.launch(id);
  if (err) toast(err);
}

// arrastar arquivos de fora
let depth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; dropzone.classList.add('on'); } });
window.addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; dropzone.classList.remove('on'); } });
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  depth = 0;
  dropzone.classList.remove('on');
  const n = await window.taiga.dropFiles(e.dataTransfer.files);
  toast(n ? `${n} adicionado(s)` : 'Use arquivos .exe, .lnk, .bat, .cmd ou .jar');
  if (n) refresh({ animate: true });
});

// clicar fora do popover fecha o popover
document.addEventListener('mousedown', (e) => { if (!popEl.contains(e.target) && !e.target.closest?.('.tile, .tab')) hidePopover(); });

// teclado: Esc fecha (popover → configurações → janela); Ctrl+Tab / Ctrl+1..9 trocam de pasta; Ctrl+, abre configurações; F2 renomeia
window.addEventListener('keydown', async (e) => {
  if (e.key === 'F2') {
    e.preventDefault();
    const t = document.activeElement?.closest?.('.tile[data-id]');
    return t ? startRenameApp(t.dataset.id) : startRename(state.active);
  }
  if (e.key === 'Escape') {
    if (popEl.classList.contains('show')) return hidePopover();
    if (pickerOpen()) return closePicker();
    return settingsOpen() ? setSettingsOpen(false) : closeWindow();
  }
  if (e.ctrlKey && e.key === ',') { e.preventDefault(); return setSettingsOpen(!settingsIsOpen()); }
  const ids = state.folders.map((f) => f.id);
  let target = null;
  if (e.ctrlKey && e.key === 'Tab') {
    const i = ids.indexOf(state.active);
    target = ids[(i + (e.shiftKey ? -1 : 1) + ids.length) % ids.length];
  } else if (e.ctrlKey && /^[1-9]$/.test(e.key)) {
    target = ids[Number(e.key) - 1];
  }
  if (target) { e.preventDefault(); await window.taiga.selectFolder(target); refresh({ animate: true }); }
});

// animação de abrir / fechar a janela
window.taiga.on('shown', (animate) => {
  content.classList.remove('leaving', 'enter');
  if (animate && animOn()) { void content.offsetWidth; content.classList.add('enter'); fadePanel(); }
  if (!storedDock()) setSettingsOpen(false); // janela solta: fecha a sobreposição; menu lateral: a janela de configurações é independente
  refresh({ animate });
});
// qualquer janela mudou algo (configurações, pastas, apps): esta janela se atualiza ao vivo
let storeRefreshTimer;
window.taiga.on('store-changed', () => { clearTimeout(storeRefreshTimer); storeRefreshTimer = setTimeout(() => refresh(), 90); });
window.taiga.on('settings-window', (open) => { state.settingsWindowOpen = open; if (!IS_SETTINGS_WINDOW) $('gear').setAttribute('aria-pressed', String(open)); });
window.taiga.on('open-settings-overlay', async () => { paintSettings(true); await refresh(); });   // menu lateral -> janela solta: configurações abrem sobre a janela
window.taiga.on('close-settings-overlay', async () => { paintSettings(false); await refresh(); }); // janela solta -> menu lateral: passam para a janela própria
window.taiga.on('dock-state', async (open) => {
  content.classList.remove('leaving', 'enter');
  if (open && animOn()) { // o menu nasce do badge: começa só com o ícone, no mesmo lugar, e expande
    pendingBadgeExpand = true;
    content.classList.add('from-badge');
    content.style.transition = '';
    content.style.width = badgeArea() + 'px';
    content.style.height = badgeArea() + 'px';
  }
  await refresh({ animate: open });
});
window.taiga.on('will-hide', () => { hidePopover(); hideTip(); if (animOn()) content.classList.add('leaving'); });

hydrateIcons(); // ícones do Lucide que estão no HTML
(async () => {
  // se esta janela nasceu de uma troca (ex.: Liquid Glass / Vidro), as configurações abertas continuam abertas
  const first = await window.taiga.state();
  state = first;
  buildSettings();
  if (IS_SETTINGS_WINDOW) { selectSection(first.uiSection, false); paintSettings(true); }
  else if (first.settingsSession) { selectSection(first.uiSection, false); paintSettings(true); }
  await refresh({ animate: true });
  window.taiga.ready(); // o main mostra a janela nova só agora, já desenhada
})();
