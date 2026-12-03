const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, shell, globalShortcut, nativeImage, nativeTheme, screen } = require('electron');
const { execFile } = require('child_process');
const { updateShortcutIcons, defaultShortcutDirs } = require('./shortcuts');
const fs = require('fs');
const path = require('path');

// ícone da marca Taiga: o .ico tem 16–256 px, então janela, bandeja e instalador pegam o tamanho certo
const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.ico');
const APP_ID = 'br.com.ravenferramentas.taiga';
const GLOBAL_SHORTCUT = 'Control+Alt+S';
const WIDTH = 560;

// Atalhos do Menu Iniciar que a detecção automática reconhece

const DEFAULT_SETTINGS = {
  badge: { size: 52, opacity: 100 }, // badge do menu lateral sob demanda: tamanho do ícone (px) e opacidade em repouso (%)
  iconBg: true,           // fundo (placa) atrás do ícone de cada app
  radius: {},             // arredondamento: general (% do padrão, 0–200) e, por nível, px (win, tile, ico, badge, menu); ausente = padrão
  themeSwap: {},          // por tema: true = variante com as cores primária e secundária invertidas
  theme: 'taiga',          // taiga | taiga-light | taiga-glass | system | dark | light | neon | glass | glass-light | dracula | nord | matrix | sunset
  material: 'acrylic',     // acrylic | mica | none
  opacity: null,           // null = padrão do tema; ou 0.2–1
  appIcon: 'auto',         // auto (segue o tema) ou o id de um ícone (taiga, neon, dracula...)
  iconShortcuts: true,     // também troca o ícone dos atalhos (Menu Iniciar, Área de Trabalho, barra de tarefas)
  font: 'poppins',         // poppins (Taiga) | default | system | manrope | inter | outfit | sora | dm-sans | plus-jakarta-sans | space-grotesk | geist | jetbrains-mono
  fontScale: 1,            // tamanho do texto: 0.8–1.4
  iconSize: 58,            // px, 36–96
  showLabels: true,        // mostrar o nome embaixo de cada app
  animations: true,
  rememberPosition: true,
  pinned: false,           // mantém a janela por cima das outras
  closeOnBlur: false,      // fechar ao clicar fora (desligado por padrão)
  launchAtLogin: false,
  layout: { mode: 'float', edge: 'left', align: 'center', visibility: 'fixed', display: null }, // float | dock
  position: null,          // { x, y } da última posição
};
// modo de cor que o Windows usa para tingir o acrílico/mica em cada tema
const FONTS = ['poppins', 'default', 'system', 'manrope', 'inter', 'outfit', 'sora', 'dm-sans', 'plus-jakarta-sans', 'space-grotesk', 'geist', 'jetbrains-mono'];
// ícones do app por tema (pacote "Taiga ícones por tema"); os temas Taiga usam o ícone verde da marca
const APP_ICONS = [
  { id: 'taiga', name: 'Taiga' }, { id: 'sistema', name: 'Sistema' }, { id: 'escuro', name: 'Escuro' }, { id: 'claro', name: 'Claro' },
  { id: 'liquid-glass', name: 'Liquid Glass' }, { id: 'glass-claro', name: 'Glass Claro' }, { id: 'neon', name: 'Neon' },
  { id: 'dracula', name: 'Dracula' }, { id: 'nord', name: 'Nord' }, { id: 'matrix', name: 'Matrix' }, { id: 'por-do-sol', name: 'Pôr do sol' },
];
const THEME_ICON = {
  taiga: 'taiga', 'taiga-light': 'taiga', 'taiga-glass': 'taiga', system: 'sistema', dark: 'escuro', light: 'claro', neon: 'neon',
  glass: 'liquid-glass', 'glass-light': 'glass-claro', dracula: 'dracula', nord: 'nord', matrix: 'matrix', sunset: 'por-do-sol',
};
const THEME_MODE = { taiga: 'dark', 'taiga-light': 'light', 'taiga-glass': 'dark', system: 'system', dark: 'dark', light: 'light', neon: 'dark', glass: 'dark', 'glass-light': 'light', dracula: 'dark', nord: 'dark', matrix: 'dark', sunset: 'dark' };

let win = null;
let tray = null;
let dialogOpen = false;
let hiding = false;
let lastHideAt = 0;
let fadeToken = 0;
let store = { initialized: false, active: null, folders: [], settings: { ...DEFAULT_SETTINGS } };
const iconCache = new Map();

// ---------- persistência ----------
const storeFile = () => path.join(app.getPath('userData'), 'taiga.json');

// O app se chamava Arsenal: se ainda não há dados do Taiga, copia as pastas e configurações do arquivo antigo
// (%APPDATA%rsenalrsenal.json). A cópia é só na primeira execução; o arquivo antigo fica intacto.
function migrateLegacyData() {
  try {
    if (fs.existsSync(storeFile()) || process.env.TAIGA_NO_LEGACY) return; // TAIGA_NO_LEGACY: só para testar a primeira execução
    const legacy = path.join(app.getPath('appData'), 'arsenal', 'arsenal.json');
    if (!fs.existsSync(legacy)) return;
    fs.mkdirSync(path.dirname(storeFile()), { recursive: true });
    fs.copyFileSync(legacy, storeFile());
  } catch { /* sem migração: começa do zero */ }
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// pastas principais, com o ícone Lucide de cada uma; nomes antigos são reaproveitados
const PRESET_FOLDERS = [
  { name: 'CyberSec', icon: 'shield-exclamation-point', aliases: ['cybersec', 'segurança', 'seguranca'] },
  { name: 'Database', icon: 'database', aliases: ['database', 'databases'] },
  { name: 'IDEs', icon: 'code-xml', aliases: ['ides', 'ide'] },
  { name: 'Browsers', icon: 'globe', aliases: ['browsers', 'browser'] },
  { name: 'IAs', icon: 'sparkles', aliases: ['ias', 'ia'] },
];
function migrateFoldersV3() {
  if ((store.schema || 0) >= 3) { store.folders.forEach((f) => { if (!f.icon) f.icon = 'folder'; }); return; }
  const rest = [...store.folders];
  const main = PRESET_FOLDERS.map((p) => {
    const i = rest.findIndex((f) => p.aliases.includes(String(f.name).trim().toLowerCase()));
    if (i < 0) return { id: newId(), name: p.name, icon: p.icon, apps: [] };
    const [f] = rest.splice(i, 1);
    f.name = p.name; f.icon = p.icon;
    return f;
  });
  rest.forEach((f) => { if (!f.icon) f.icon = 'folder'; });
  store.folders = [...main, ...rest];
  store.schema = 3;
}

// "Recentes": pasta padrão que lista os apps abertos há pouco (vem primeiro; não tem apps próprios)
function migrateFolders() {
  migrateFoldersV3();
  if ((store.schema || 0) < 4) {
    if (!store.folders.some((f) => f.special === 'recent')) {
      store.folders.unshift({ id: 'recent', name: 'Recentes', icon: 'rotate-ccw-clock', special: 'recent', apps: [] });
    }
    store.schema = 4;
  }
}

function loadStore() {
  let data = null;
  try { data = JSON.parse(fs.readFileSync(storeFile(), 'utf8')); } catch { /* primeira execução */ }
  if (data) {
    if (Array.isArray(data.folders)) {
      store = { ...store, ...data };
    } else if (Array.isArray(data.apps)) {
      // migração do formato antigo (uma pasta só)
      store.initialized = !!data.initialized;
      store.folders = [{ id: newId(), name: data.title || 'Segurança', apps: data.apps.map(({ id, name, path: p }) => ({ id, name, path: p })) }];
    }
  }
  if (!data) { // primeira execução: sem pastas prontas; a interface mostra um guia de boas-vindas para criar as primeiras
    store.folders = [{ id: 'recent', name: 'Recentes', icon: 'rotate-ccw-clock', special: 'recent', apps: [] }];
    store.schema = 5;
    store.onboarded = false;
  } else if (store.onboarded === undefined) store.onboarded = true; // quem já usava o app não vê o guia
  store.settings = { ...DEFAULT_SETTINGS, ...(store.settings || {}) };
  store.settings.layout = { ...DEFAULT_SETTINGS.layout, ...(store.settings.layout || {}) };
  store.settings.themeSwap = { ...(store.settings.themeSwap || {}) };
  store.settings.radius = { ...(store.settings.radius || {}) };
  store.settings.badge = { ...DEFAULT_SETTINGS.badge, ...(store.settings.badge || {}) };
  if (!store.folders.length) store.folders = [{ id: newId(), name: 'Apps', apps: [] }];
  migrateFolders();
  // identidade Taiga: quem nunca escolheu fonte passa para a Poppins (uma vez)
  if ((store.schema || 0) < 5) {
    if (store.settings.font === 'default') store.settings.font = 'poppins';
    store.schema = 5;
  }
  if (!store.folders.some((f) => f.id === store.active)) store.active = store.folders[0].id;
}
// avisa todas as janelas que algo mudou (ex.: a janela de configurações altera o menu lateral e ele se atualiza ao vivo)
let broadcastTimer = null;
function broadcastChanged() {
  clearTimeout(broadcastTimer);
  broadcastTimer = setTimeout(() => {
    for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('store-changed');
  }, 60);
}

function saveStore(silent = false) {
  fs.mkdirSync(path.dirname(storeFile()), { recursive: true });
  // grava em arquivo temporário e renomeia: um desligamento no meio não corrompe as configurações
  const tmp = storeFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, storeFile());
  if (!silent) broadcastChanged();
}

const RECENT_LIMIT = 12;
const isSpecial = (f) => !!f && f.special === 'recent';
const folderById = (id) => store.folders.find((f) => f.id === id);
const activeFolder = () => folderById(store.active) || store.folders[0];
// apps abertos recentemente (de todas as pastas), do mais novo para o mais antigo, sem repetir o mesmo programa
function recentApps() {
  const seen = new Set();
  const out = [];
  store.folders.flatMap((f) => f.apps).filter((a) => a.lastLaunch).sort((a, b) => b.lastLaunch - a.lastLaunch).forEach((a) => {
    const k = a.path.toLowerCase();
    if (!seen.has(k) && out.length < RECENT_LIMIT) { seen.add(k); out.push(a); }
  });
  return out;
}
// onde entram apps novos: a pasta aberta (ou a primeira pasta comum, se a aberta for Recentes)
const targetFolder = () => {
  const f = activeFolder();
  return isSpecial(f) ? (store.folders.find((x) => !isSpecial(x)) || f) : f;
};

function findApp(id) {
  for (const folder of store.folders) {
    const a = folder.apps.find((x) => x.id === id);
    if (a) return { app: a, folder };
  }
  return null;
}

// ---------- apps ----------
function addPaths(paths, folder = targetFolder()) {
  let added = 0;
  for (const p of paths) {
    if (!p || !fs.existsSync(p)) continue;
    const ext = path.extname(p).toLowerCase();
    if (!['.exe', '.lnk', '.bat', '.cmd', '.jar'].includes(ext)) continue;
    if (folder.apps.some((a) => a.path.toLowerCase() === p.toLowerCase())) continue;
    folder.apps.push({ id: newId(), name: path.basename(p, ext), path: p });
    added++;
  }
  if (added) saveStore();
  return added;
}

// ---------- apps instalados (Microsoft Store, PWA e programas do Menu Iniciar) ----------
// Esses apps não têm .exe/.lnk para escolher: o Windows os abre por um identificador (AppUserModelID),
// por exemplo "Claude_pzs8sxrjxfjjc!Claude". A lista vem do mesmo lugar do Menu Iniciar (Get-StartApps).
const SHELL_PREFIX = 'shell:AppsFolder\\';
const shellPath = (appId) => SHELL_PREFIX + appId;

function psJson(script) {
  return new Promise((resolve) => {
    const wrapped = '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; ' + script;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', wrapped],
      { timeout: 25000, maxBuffer: 32 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
        if (err) return resolve(null);
        try { resolve(JSON.parse(stdout.trim() || 'null')); } catch { resolve(null); }
      });
  });
}

// store = app empacotado da Microsoft Store; pwa = site instalado pelo Chrome/Edge; desktop = programa comum
const installedKind = (id) => (/_crx_/i.test(id) ? 'pwa' : id.includes('!') ? 'store' : 'desktop');

// atalhos (.lnk) e executáveis (.exe) soltos: Menu Iniciar, Área de Trabalho e as pastas de programas.
// kind: 'shortcut' | 'exe'. O identificador é "f:" + caminho (os apps do Start usam o AppUserModelID).
const FILE_ID = 'f:';
const NOISE = /unins|uninst|desinstal|remove|setup|install|updat|upgrade|crash|helper|redist|vcredist|dotnet|elevat|notification|repair|migrat|service|launcher_?host|chrome_proxy|cef|webview|stub|report|diagnos|support|eula|readme|licen/i;
async function scanDir(dir, depth, exts, out, limit) {
  if (depth < 0 || out.length >= limit) return;
  let items;
  try { items = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
  const dirs = [];
  for (const it of items) {
    const full = path.join(dir, it.name);
    if (it.isDirectory()) { if (!/^(windows|\$|node_modules|\.|cache|temp|logs?|locales?|resources|plugins?|runtime|jre|bin32)/i.test(it.name)) dirs.push(full); continue; }
    const ext = path.extname(it.name).toLowerCase();
    if (exts.includes(ext) && !NOISE.test(it.name)) out.push({ file: full, ext });
  }
  for (let i = 0; i < dirs.length; i += 8) await Promise.all(dirs.slice(i, i + 8).map((d) => scanDir(d, depth - 1, exts, out, limit)));
}
async function scanFiles() {
  const env = process.env, home = env.USERPROFILE || '';
  const jobs = [];
  const lnk = [], exe = [];
  const startMenus = [path.join(env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'), path.join(env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
  const desktops = [path.join(home, 'Desktop'), path.join(env.PUBLIC || 'C:\\Users\\Public', 'Desktop'), path.join(home, 'OneDrive', 'Desktop')];
  startMenus.forEach((d) => jobs.push(scanDir(d, 4, ['.lnk'], lnk, 1500)));
  desktops.forEach((d) => jobs.push(scanDir(d, 1, ['.lnk', '.exe'], lnk, 500)));
  [env.ProgramW6432 || env.ProgramFiles, env['ProgramFiles(x86)'], path.join(env.LOCALAPPDATA || '', 'Programs')]
    .filter(Boolean).forEach((d) => jobs.push(scanDir(d, 2, ['.exe'], exe, 2500)));
  await Promise.all(jobs);
  const out = [], seenPath = new Set();
  for (const { file, ext } of [...lnk, ...exe]) {
    const key = file.toLowerCase();
    if (seenPath.has(key)) continue;
    seenPath.add(key);
    out.push({ name: path.basename(file, ext), id: FILE_ID + file, kind: ext === '.lnk' ? 'shortcut' : 'exe' });
  }
  return out;
}

let installedCache = { at: 0, list: [] };
async function listInstalled(force) {
  if (!force && installedCache.list.length && Date.now() - installedCache.at < 60000) return installedCache.list;
  const [raw, files] = await Promise.all([psJson('Get-StartApps | Sort-Object Name | ConvertTo-Json -Compress'), scanFiles().catch(() => [])]);
  const seen = new Set();
  const apps = (Array.isArray(raw) ? raw : raw ? [raw] : [])
    .filter((x) => x && x.Name && x.AppID && !seen.has(x.AppID) && seen.add(x.AppID))
    .map((x) => ({ name: String(x.Name), id: String(x.AppID), kind: installedKind(String(x.AppID)) }));
  // o mesmo programa pode aparecer como app do Menu Iniciar, atalho e executável: mostra uma vez só.
  // Atalho (.lnk) vale mais que o item "Windows" do Menu Iniciar (alguns trazem o identificador errado, como o do Docker Desktop,
  // que aponta para as configurações); o .exe só entra se nada com o mesmo nome já existe.
  const shortcuts = [], shortNames = new Set();
  for (const f of files) if (f.kind === 'shortcut' && !shortNames.has(f.name.toLowerCase())) { shortNames.add(f.name.toLowerCase()); shortcuts.push(f); }
  const keptApps = apps.filter((x) => x.kind !== 'desktop' || !shortNames.has(x.name.toLowerCase()));
  const names = new Set([...keptApps.map((x) => x.name.toLowerCase()), ...shortNames]);
  const exes = files.filter((f) => f.kind === 'exe' && !names.has(f.name.toLowerCase()) && names.add(f.name.toLowerCase()));
  const list = [...keptApps, ...shortcuts, ...exes].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
  if (list.length) installedCache = { at: Date.now(), list };
  return list.length ? list : installedCache.list;
}

// pasta de instalação de cada pacote da Store (para ler o ícone em alta resolução do manifesto)
let appxPromise = null;
function getAppxLocations() {
  if (!appxPromise) {
    appxPromise = psJson('Get-AppxPackage | Select-Object PackageFamilyName, InstallLocation | ConvertTo-Json -Compress').then((raw) => {
      const map = {};
      for (const p of Array.isArray(raw) ? raw : raw ? [raw] : []) if (p && p.PackageFamilyName && p.InstallLocation) map[p.PackageFamilyName] = p.InstallLocation;
      return map;
    });
  }
  return appxPromise;
}

// o manifesto (AppxManifest.xml) aponta o logo; os arquivos têm variantes (targetsize-256, scale-200...)
function storeLogo(location, appId) {
  try {
    const xml = fs.readFileSync(path.join(location, 'AppxManifest.xml'), 'utf8');
    const at = appId ? xml.indexOf(`Id="${appId}"`) : -1;
    const logo = ((at >= 0 ? xml.slice(at) : xml).match(/Square44x44Logo="([^"]+)"/) || xml.match(/Square44x44Logo="([^"]+)"/) || [])[1];
    if (!logo) return '';
    const rel = logo.split(/[\\/]/).join(path.sep);
    const dir = path.join(location, path.dirname(rel));
    const ext = path.extname(rel);
    const base = path.basename(rel, ext);
    const have = new Set(fs.readdirSync(dir));
    const order = ['targetsize-256', 'targetsize-128', 'targetsize-96', 'targetsize-64', 'targetsize-48', 'scale-400', 'scale-200', 'scale-150', 'scale-125']
      .map((s) => `${base}.${s}${ext}`).concat(`${base}${ext}`);
    for (const f of order) {
      if (!have.has(f)) continue;
      const img = nativeImage.createFromPath(path.join(dir, f));
      if (!img.isEmpty()) return img.resize({ width: 96, height: 96, quality: 'best' }).toDataURL();
    }
  } catch { /* sem acesso ao pacote: usa o ícone do shell */ }
  return '';
}

// GUIDs de pastas conhecidas do Windows que aparecem no começo dos identificadores do Menu Iniciar
const KNOWN_DIRS = {
  '6D809377-6AF0-444B-8957-A3773F02200E': process.env.ProgramW6432 || 'C:\\Program Files',
  '7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E': process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
  '1AC14E77-02E7-4E5D-B744-2EB1AE5198B7': path.join(process.env.windir || 'C:\\Windows', 'System32'),
  'D65231B0-B2F1-4857-A4CE-A8E7C6EA7D27': path.join(process.env.windir || 'C:\\Windows', 'SysWOW64'),
  'F38BF404-1D43-42F2-9305-67DE0B28FC23': process.env.windir || 'C:\\Windows',
  'F1B32785-6FBA-4FCF-9D55-7B8E7F157091': process.env.LOCALAPPDATA || '',
  '3EB685DB-65F9-4CF6-A03A-E3EF65729F3D': process.env.APPDATA || '',
};
function resolveAppIdPath(id) {
  const m = id.match(/^\{([0-9A-Fa-f-]{36})\}[\\/](.+)$/);
  if (m) { const base = KNOWN_DIRS[m[1].toUpperCase()]; return base ? path.join(base, m[2]) : null; }
  return /^[A-Za-z]:[\\/]/.test(id) ? id : null;
}

const installedIconCache = new Map();
async function installedIcon(appId) {
  if (installedIconCache.has(appId)) return installedIconCache.get(appId);
  let url = '';
  if (appId.startsWith(FILE_ID)) { // atalho/executável solto
    url = await iconFor({ path: appId.slice(FILE_ID.length) });
    installedIconCache.set(appId, url);
    return url;
  }
  if (appId.includes('!')) {
    const [family, aid] = appId.split('!');
    const loc = (await getAppxLocations())[family];
    if (loc) url = storeLogo(loc, aid);
  }
  // programa comum: o identificador é o caminho do .exe (às vezes com o GUID de uma pasta conhecida); o ícone do
  // arquivo é melhor que o genérico do shell
  const exe = resolveAppIdPath(appId);
  if (!url && exe && fs.existsSync(exe)) url = await iconFromFile(exe, true);
  if (!url) {
    try {
      const img = await app.getFileIcon(shellPath(appId), { size: 'large' });
      if (!img.isEmpty()) url = img.toDataURL();
    } catch { /* sem ícone: a interface desenha uma letra */ }
  }
  installedIconCache.set(appId, url);
  return url;
}

function addInstalled(items) {
  const folder = targetFolder();
  let added = 0;
  for (const it of Array.isArray(items) ? items : []) {
    const appId = String(it && it.id || '');
    const name = String(it && it.name || '').trim().slice(0, 40);
    if (appId.startsWith(FILE_ID)) { // atalho/executável: entra pelo caminho, como os arquivos adicionados antes
      const p = appId.slice(FILE_ID.length);
      if (!name || !fs.existsSync(p) || folder.apps.some((a) => a.path.toLowerCase() === p.toLowerCase())) continue;
      folder.apps.push({ id: newId(), name, path: p });
      added++;
      continue;
    }
    if (!appId || !name || folder.apps.some((a) => a.appId === appId)) continue;
    folder.apps.push({ id: newId(), name, path: shellPath(appId), appId });
    added++;
  }
  if (added) saveStore();
  return { added, folder: folder.name };
}

// ---------- ícones ----------
let genericExePng = null;
async function genericIcon() {
  if (genericExePng === null) {
    try { genericExePng = (await app.getFileIcon('C:\\__taiga_inexistente__.exe', { size: 'large' })).toPNG(); }
    catch { genericExePng = Buffer.alloc(0); }
  }
  return genericExePng;
}

// procura um .ico perto do executável (instaladores como install4j deixam um)
function findIcoNear(file) {
  const dir = path.dirname(file);
  let best = null;
  for (const d of [dir, path.join(dir, '.install4j'), path.join(dir, 'resources'), path.join(dir, 'icons')]) {
    let items;
    try { items = fs.readdirSync(d); } catch { continue; }
    for (const n of items) {
      if (!n.toLowerCase().endsWith('.ico')) continue;
      const full = path.join(d, n);
      const size = fs.statSync(full).size;
      if (!best || size > best.size) best = { full, size };
    }
    if (best) break;
  }
  return best && best.full;
}

async function iconFromFile(file, rejectGeneric) {
  try {
    if (file.toLowerCase().endsWith('.ico')) {
      const img = nativeImage.createFromPath(file);
      return img.isEmpty() ? '' : img.resize({ width: 96, height: 96, quality: 'best' }).toDataURL();
    }
    const img = await app.getFileIcon(file, { size: 'large' });
    if (img.isEmpty()) return '';
    if (rejectGeneric && img.toPNG().equals(await genericIcon())) return '';
    return img.toDataURL();
  } catch { return ''; }
}

async function loadIcon(entry) {
  if (entry.appId) return installedIcon(entry.appId); // app da Store / PWA / Menu Iniciar
  const candidates = [];
  let target = entry.path;
  if (entry.path.toLowerCase().endsWith('.lnk')) {
    try {
      const link = shell.readShortcutLink(entry.path);
      if (link.icon && fs.existsSync(link.icon)) candidates.push(link.icon);
      if (link.target && fs.existsSync(link.target)) { candidates.push(link.target); target = link.target; }
    } catch { /* ignora */ }
  }
  if (!candidates.length) candidates.push(entry.path);

  for (const c of candidates) {
    const url = await iconFromFile(c, true);
    if (url) return url;
  }
  const near = findIcoNear(target);
  if (near) {
    const url = await iconFromFile(near, false);
    if (url) return url;
  }
  return ''; // a interface desenha uma letra colorida
}

async function iconFor(entry) {
  if (!iconCache.has(entry.path)) iconCache.set(entry.path, await loadIcon(entry));
  return iconCache.get(entry.path);
}

async function buildState() {
  const folder = activeFolder();
  const list = isSpecial(folder) ? recentApps() : folder.apps;
  const apps = await Promise.all(list.map(async (a) => ({
    id: a.id,
    name: a.name,
    missing: a.appId ? false : !fs.existsSync(a.path),
    icon: await iconFor(a),
  })));
  return {
    active: folder.id,
    onboarding: store.onboarded === false,
    recent: isSpecial(folder),
    folders: store.folders.map((f) => ({ id: f.id, name: f.name, icon: f.icon || 'folder', special: f.special || null, count: isSpecial(f) ? recentApps().length : f.apps.length })),
    apps,
    settings: store.settings,
    windowClear: clearWin,
    settingsWindowOpen: settingsWinOpen(),
    appIcons: APP_ICONS,
    appIconNow: currentIconId(),
    layoutNow: layout(),
    settingsSession,
    uiSection,
    margin: winMargin,
    badge: isBadge(),
    dockExpanded: expanded,
    displays: screen.getAllDisplays().map((d, i) => ({
      id: d.id, primary: d.id === screen.getPrimaryDisplay().id, label: `Monitor ${i + 1}`,
      bounds: d.bounds, scale: d.scaleFactor,
    })),
    // monitor em uso agora: o do menu lateral (escolhido) ou aquele onde está a janela solta
    displayNow: (isDock() ? dockDisplay() : screen.getDisplayMatching(win.getBounds())).id,
    version: app.getVersion(),
  };
}

// ---------- janela de configurações (usada no menu lateral) ----------
// Com o menu lateral ativo as configurações abrem numa janela própria, e o menu continua visível e se atualiza
// ao vivo enquanto você muda tema, layout, ícones, monitor etc.
let settingsWin = null;
const SETTINGS_CONTENT_H = 640;
const settingsWinOpen = () => !!(settingsWin && !settingsWin.isDestroyed() && settingsWin.isVisible());

function openSettingsWindow() {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.show(); settingsWin.focus(); return; }
  const wa = dockDisplay().workArea;
  const m = 18;
  const w = WIDTH + 2 * m;
  const h = Math.min(SETTINGS_CONTENT_H, wa.height - 40) + 2 * m;
  const sw = new BrowserWindow({
    x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2), width: w, height: h,
    useContentSize: true, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    show: false, transparent: true, hasShadow: false, thickFrame: false, backgroundColor: '#00000000', skipTaskbar: true, icon: windowIconPath(),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  settingsWin = sw;
  sw.setContentSize(w, h); // mesma medida exata da janela solta (sem sobra da moldura invisível)
  sw.setMenuBarVisibility(false);
  sw.setAlwaysOnTop(true, 'floating');
  sw.loadFile(path.join(__dirname, 'index.html'), { hash: 'settings' });
  const reveal = () => { if (sw.isDestroyed() || sw.isVisible()) return; sw.show(); sw.focus(); if (win && !win.isDestroyed()) win.webContents.send('settings-window', true); };
  sw.webContents.once('did-finish-load', () => setTimeout(reveal, 1800)); // segurança: se a interface demorar, mostra mesmo assim
  sw.__reveal = reveal; // chamado quando a interface termina de desenhar (ui:ready)
  sw.on('closed', () => {
    if (settingsWin === sw) settingsWin = null;
    if (win && !win.isDestroyed()) win.webContents.send('settings-window', false);
  });
}
function closeSettingsWindow() { if (settingsWin && !settingsWin.isDestroyed()) settingsWin.close(); }

// janela solta <-> menu lateral com as configurações abertas: elas trocam de "superfície" (sobreposição na janela / janela própria)
function reconcileSettingsSurface() {
  if (dockStored() && settingsSession) {          // estava em janela solta com configurações abertas e foi para o menu lateral
    settingsSession = false;
    return 'to-window';
  }
  if (!dockStored() && settingsWinOpen()) {       // estava no menu lateral com a janela de configurações e voltou para janela solta
    closeSettingsWindow();
    settingsSession = true;
    floatHeight = Math.max(floatHeight, SETTINGS_CONTENT_H);
    return 'to-overlay';
  }
  return null;
}

// ---------- janela ----------
// Modos de layout:
//  - "float": janela solta (arrastável, com posição lembrada)
//  - "dock":  menu lateral encostado em uma borda (esquerda/topo/direita), com alinhamento (início/centro/fim)
//             e visibilidade "fixa" ou "sob demanda" (um badge pequeno que expande ao passar o mouse/clicar)
// Janela transparente ("vidro" e o badge): não há moldura nem sombra do sistema, então a janela ganha
// uma margem para a sombra e os cantos arredondados são desenhados em CSS. Alternar entre transparente
// e normal exige recriar a janela (a opção `transparent` só vale na criação).
const GLASS_MARGIN = 32;   // janela solta transparente
const DOCK_MARGIN = 18;    // menu lateral expandido
const BADGE_MARGIN = 18;   // badge recolhido: mesma margem do menu expandido, assim o ícone não muda de lugar ao expandir/recolher
const badgeSize = () => (store.settings.badge.size || 52) + 16; // área do badge = barra recolhida: ícone + 8 px de preenchimento de cada lado
const DOCK_GAP = 10;       // distância do painel até a borda da tela
let clearWin = false;      // a janela atual é transparente?
let winMargin = 0;         // margem realmente aplicada à janela atual
let expanded = false;      // dock sob demanda: menu expandido?
let floatHeight = 440;
let dockContent = { w: 392, h: 420 };

// "layout efetivo": enquanto as configurações estão abertas a janela vira "solta" (precisa de espaço), e ao fechar
// volta ao layout escolhido. O layout salvo (store.settings.layout) nunca muda por causa disso.
let settingsSession = false;   // configurações abertas?
let uiSection = 'theme';       // seção aberta nas configurações (sobrevive à troca de janela)
let swap = null;               // troca de janela em andamento

const storedLayout = () => store.settings.layout;
const layout = () => (settingsSession ? { ...storedLayout(), mode: 'float' } : storedLayout());
const dockStored = () => storedLayout().mode === 'dock';
const onDemandStored = () => dockStored() && storedLayout().visibility === 'ondemand';
const isDock = () => layout().mode === 'dock';
const isOnDemand = () => isDock() && layout().visibility === 'ondemand';
const isBadge = () => isOnDemand() && !expanded;
// janela transparente: necessária para o vidro e para o menu lateral (barra + espaço livre para popovers).
// Acrílico/Mica reais só funcionam em janela comum, por isso trocar entre os dois tipos recria a janela (sem piscar).
// Todas as janelas são transparentes: só assim o app tem cantos arredondados (do tamanho que você escolher) e nenhuma sombra do
// sistema. Acrílico e Mica viram um visual translúcido desenhado pelo app (o Windows só desfoca janelas comuns, que têm moldura e sombra).
const wantClear = () => true;
const desiredMargin = () => (!clearWin ? 0 : isBadge() ? BADGE_MARGIN : isDock() ? DOCK_MARGIN : GLASS_MARGIN);
const margin = () => winMargin;
const dockDisplay = () => screen.getAllDisplays().find((d) => d.id === layout().display) || screen.getPrimaryDisplay();

function createWindow() {
  clearWin = wantClear();
  winMargin = desiredMargin();
  const m = winMargin;
  win = new BrowserWindow({
    width: WIDTH + 2 * m,
    height: 440 + 2 * m,
    useContentSize: true,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    show: false,
    icon: windowIconPath(),
    backgroundColor: '#00000000',
    hasShadow: false, // sem sombra do sistema em volta do app (janela transparente ou normal)
    thickFrame: false, // no Windows, é o que tira de verdade a sombra do DWM em janela com Acrílico/Mica
    ...(clearWin
      ? { transparent: true }
      : { backgroundMaterial: 'acrylic', roundedCorners: true }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // o preload precisa de webUtils
    },
  });
  const w = win;
  w.setMenuBarVisibility(false);
  w.loadFile(path.join(__dirname, 'index.html'));

  w.on('blur', () => {
    if (w !== win || !store.settings.closeOnBlur || dialogOpen || !w.isVisible() || w.webContents.isDevToolsOpened()) return;
    if (settingsSession && dockStored()) return;      // configurações abertas sobre o menu lateral: não fecha sozinhas
    if (isDock()) { if (isOnDemand() && expanded) setExpanded(false); return; } // menu fixo nunca fecha sozinho
    hideWindow();
  });
  // 'moved' dispara quando o usuário solta a janela depois de arrastar (só existe no modo solto)
  w.on('moved', () => {
    if (w !== win || isDock() || !store.settings.rememberPosition) return;
    const [x, y] = w.getPosition();
    store.settings.position = { x: x + winMargin, y: y + winMargin }; // guarda a origem do painel, não da janela
    saveStore(true);
  });
  applyNative();
  applyGeometry();
}

// Troca a janela (transparente <-> normal) SEM piscar: a nova é criada escondida, carrega a interface e só
// aparece, no mesmo lugar, quando já está desenhada; a antiga some depois. Nada de "reiniciar" na tela.
function recreateWindow(prevMode) {
  if (swap) return; // já trocando
  const old = win;
  const wasVisible = old.isVisible();
  const wasFocused = old.isFocused();
  const [ox, oy] = old.getPosition();
  const panelX = ox + winMargin, panelY = oy + winMargin;
  hiding = false;
  fadeToken++;
  if (!onDemandStored()) expanded = false;
  createWindow(); // `win` passa a ser a nova janela (ainda escondida)
  const fresh = win;
  if (isDock()) applyGeometry();
  else if (prevMode === 'dock') placeWindow();                     // vindo do menu lateral: posição salva da janela solta
  else fresh.setPosition(panelX - winMargin, panelY - winMargin);  // só trocou o fundo: o painel não sai do lugar
  const finish = () => {
    if (!swap || swap.fresh !== fresh) return;
    swap = null;
    if (wasVisible || dockStored()) {
      if (isDock() || !wasFocused) fresh.showInactive(); else { fresh.show(); fresh.focus(); }
    }
    setTimeout(() => { if (!old.isDestroyed()) old.destroy(); }, 160);
  };
  swap = { old, fresh, finish };
  setTimeout(finish, 2500); // segurança: se a interface demorar, mostra mesmo assim
}

// ---------- ícone do app: segue o tema (automático) ou o escolhido ----------
// Os .ico ficam em resources\icons (instalado) ou build\icons (desenvolvimento): precisam ser arquivos reais no disco
// porque os atalhos do Windows não leem de dentro do asar.
const iconsDir = () => (app.isPackaged ? path.join(process.resourcesPath, 'icons') : path.join(__dirname, '..', 'build', 'icons'));
const iconFile = (id) => path.join(iconsDir(), `${id}.ico`);
function currentIconId() {
  const s = store.settings;
  if (s.appIcon !== 'auto' && APP_ICONS.some((i) => i.id === s.appIcon)) return s.appIcon;
  return THEME_ICON[s.theme] || 'taiga';
}
const windowIconPath = () => (fs.existsSync(iconFile(currentIconId())) ? iconFile(currentIconId()) : ICON_PATH);

let appliedIconKey = null;
function syncAppIcon() {
  const id = currentIconId();
  const file = iconFile(id);
  if (!fs.existsSync(file)) return;
  const img = nativeImage.createFromPath(file);
  if (win && !win.isDestroyed()) win.setIcon(img);            // botão da barra de tarefas / Alt+Tab
  if (tray && !tray.isDestroyed()) tray.setImage(img);        // bandeja
  // atalhos: só no app instalado (em desenvolvimento o executável é o do Electron). Desligado = volta ao ícone padrão do .exe.
  const on = !!store.settings.iconShortcuts;
  const key = `${id}:${on}`;
  if (key !== appliedIconKey && app.isPackaged) {
    appliedIconKey = key;
    updateShortcutIcons(on ? file : process.execPath, { exe: process.execPath, dirs: defaultShortcutDirs(app) });
  }
}

// aplica no sistema o que depende de API nativa
function applyNative() {
  const s = store.settings;
  nativeTheme.themeSource = THEME_MODE[s.theme] || 'system';
  if (win && !win.isDestroyed()) {
    if (!clearWin) {
      try { win.setBackgroundMaterial(s.material === 'clear' ? 'none' : s.material); } catch { /* Windows antigo */ }
    }
    // o menu lateral/badge ficam sempre por cima e não ocupam a barra de tarefas (mesmo com as configurações abertas)
    if (dockStored()) win.setAlwaysOnTop(true, 'floating'); else win.setAlwaysOnTop(!!s.pinned);
    win.setSkipTaskbar(dockStored());
  }
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!s.launchAtLogin, args: ['--hidden'] });
  syncAppIcon();
}

// posição e tamanho do menu lateral: o PAINEL (sem a margem) encosta na borda do monitor escolhido
function dockBounds(w, h, m) {
  const wa = dockDisplay().workArea;
  const pw = w - 2 * m, ph = h - 2 * m;
  const { edge, align } = layout();
  let px, py;
  if (edge === 'top') {
    py = wa.y + DOCK_GAP;
    px = align === 'start' ? wa.x + DOCK_GAP : align === 'end' ? wa.x + wa.width - DOCK_GAP - pw : wa.x + (wa.width - pw) / 2;
  } else {
    px = edge === 'left' ? wa.x + DOCK_GAP : wa.x + wa.width - DOCK_GAP - pw;
    py = align === 'start' ? wa.y + DOCK_GAP : align === 'end' ? wa.y + wa.height - DOCK_GAP - ph : wa.y + (wa.height - ph) / 2;
  }
  return { x: Math.round(px - m), y: Math.round(py - m), width: Math.round(w), height: Math.round(h) };
}

// anima o tamanho/posição da janela (ease-out): ao abrir/fechar as configurações e quando a altura se ajusta aos itens
let tweenToken = 0;
function moveWindowTo(target, smooth) {
  const token = ++tweenToken; // qualquer chamada nova cancela a animação anterior
  const from = win.getBounds();
  if (from.x === target.x && from.y === target.y && from.width === target.width && from.height === target.height) return;
  if (!smooth || !store.settings.animations || !win.isVisible()) { win.setBounds(target); return; }
  const start = Date.now();
  const ms = 240;
  const step = () => {
    if (token !== tweenToken || !win || win.isDestroyed()) return;
    const t = Math.min(1, (Date.now() - start) / ms);
    const e = 1 - Math.pow(1 - t, 3);
    win.setBounds({
      x: Math.round(from.x + (target.x - from.x) * e),
      y: Math.round(from.y + (target.y - from.y) * e),
      width: Math.round(from.width + (target.width - from.width) * e),
      height: Math.round(from.height + (target.height - from.height) * e),
    });
    if (t < 1) setTimeout(step, 8);
  };
  step();
}

// aplica tamanho/posição de acordo com o layout atual (smooth: anima; place: vai para o lugar salvo da janela solta)
function applyGeometry({ smooth = false, place = false } = {}) {
  if (!win || win.isDestroyed()) return;
  winMargin = clearWin ? desiredMargin() : 0;
  const m = winMargin;
  if (!isDock()) {
    const wb = win.getBounds(), cb = win.getContentBounds();
    let w = WIDTH + 2 * m + (wb.width - cb.width);
    let h = floatHeight + 2 * m + (wb.height - cb.height);
    if (!place) { // arredondamento de DPI fracionário: não deixa a largura/altura oscilar 1–2 px a cada ajuste
      if (Math.abs(wb.width - w) <= 2) w = wb.width;
      if (Math.abs(wb.height - h) <= 2) h = wb.height;
    }
    const o = place ? placementOrigin(w, h) : { x: wb.x, y: wb.y };
    const c = clampToDisplay(o.x, o.y, w, h); // não deixa a janela sair do monitor quando cresce
    moveWindowTo({ x: c.x, y: c.y, width: w, height: h }, smooth);
    return;
  }
  const size = isBadge() ? badgeSize() + 2 * m : null;
  const w = size ?? dockContent.w + 2 * m;
  const h = size ?? dockContent.h + 2 * m;
  moveWindowTo(dockBounds(w, h, m), smooth);
}

function setExpanded(v, focus = false) {
  if (!isOnDemand() || !win) return;
  if (!v && (dialogOpen || settingsWinOpen())) return; // diálogo ou janela de configurações abertos: o menu fica aberto para você ver as mudanças
  if (v !== expanded) {
    expanded = v;
    applyGeometry();
    if (!win.isVisible()) win.showInactive();
    win.webContents.send('dock-state', v);
  }
  if (v && focus) win.focus();
}

function applySettings(prevMode) {
  if (win && !win.isDestroyed() && wantClear() !== clearWin) { recreateWindow(prevMode); return; }
  if (!onDemandStored()) expanded = false;
  applyNative();
  applyGeometry();
  if (prevMode === 'dock' && !dockStored()) placeWindow();   // voltou para janela solta
  if (dockStored() && !win.isVisible()) win.showInactive();   // menu lateral/badge sempre visíveis
}

// ---------- posição (vários monitores) ----------
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

function clampToDisplay(x, y, w, h) {
  const d = screen.getDisplayMatching({ x, y, width: w, height: h }).workArea;
  return {
    x: Math.round(Math.min(Math.max(x, d.x), d.x + d.width - w)),
    y: Math.round(Math.min(Math.max(y, d.y), d.y + d.height - h)),
  };
}

// origem (canto da janela) onde a janela solta deve ficar: posição salva, se ainda visível, ou centro do monitor do mouse
function placementOrigin(w, h) {
  const m = winMargin;
  const saved = store.settings.rememberPosition && store.settings.position;
  // só usa a posição salva se ela ainda estiver visível em algum monitor (ex.: monitor foi desconectado)
  if (saved && screen.getAllDisplays().some((d) => overlap(d.workArea, { x: saved.x, y: saved.y, width: w - 2 * m, height: h - 2 * m }) > 120 * 120)) {
    // o painel (sem a margem) é que precisa caber no monitor
    const p = clampToDisplay(saved.x, saved.y, w - 2 * m, h - 2 * m);
    return { x: p.x - m, y: p.y - m };
  }
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  return { x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2) };
}

// janela solta: leva a janela para o centro do monitor escolhido e guarda a posição
function moveFloatToDisplay(id) {
  if (!win || win.isDestroyed()) return;
  const d = screen.getAllDisplays().find((x) => x.id === id) || screen.getPrimaryDisplay();
  const b = win.getBounds();
  const wa = d.workArea;
  moveWindowTo({ x: Math.round(wa.x + (wa.width - b.width) / 2), y: Math.round(wa.y + (wa.height - b.height) / 2), width: b.width, height: b.height }, true);
  if (store.settings.rememberPosition) {
    store.settings.position = { x: Math.round(wa.x + (wa.width - b.width) / 2) + winMargin, y: Math.round(wa.y + (wa.height - b.height) / 2) + winMargin };
    saveStore();
  }
}

function placeWindow() {
  const b = win.getBounds();
  const o = placementOrigin(b.width, b.height);
  win.setPosition(o.x, o.y);
}

function centerOnCursorDisplay() {
  const b = win.getBounds();
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  win.setPosition(Math.round(wa.x + (wa.width - b.width) / 2), Math.round(wa.y + (wa.height - b.height) / 2));
}

// ---------- mostrar / esconder com animação ----------
// Janela transparente: o fade é feito só em CSS (a opacidade nativa não é confiável nesse modo).
function fade(from, to, ms, done) {
  const token = ++fadeToken;
  if (clearWin) {
    if (done) setTimeout(() => { if (token === fadeToken) done(); }, ms);
    return;
  }
  const start = Date.now();
  win.setOpacity(from);
  const tick = () => {
    if (token !== fadeToken || win.isDestroyed()) return;
    const t = Math.min(1, (Date.now() - start) / ms);
    const e = 1 - (1 - t) ** 3; // ease-out
    win.setOpacity(from + (to - from) * e);
    if (t < 1) setTimeout(tick, 12); else if (done) done();
  };
  tick();
}

function showWindow() {
  if (!win) return;
  if (isOnDemand()) { setExpanded(true, true); return; }
  const animate = store.settings.animations;
  fadeToken++;     // cancela um fechamento em andamento
  hiding = false;
  if (!win.isVisible()) {
    if (isDock()) applyGeometry(); else placeWindow();
    if (animate && !clearWin) win.setOpacity(0);
  }
  win.show();
  win.focus();
  win.webContents.send('shown', animate);
  if (clearWin) return;
  if (animate) fade(win.getOpacity(), 1, 170); else win.setOpacity(1);
}

function hideWindow() {
  if (!win || !win.isVisible() || hiding) return;
  if (isOnDemand()) { setExpanded(false); return; } // sob demanda: "fechar" só recolhe para o badge
  lastHideAt = Date.now();
  if (!store.settings.animations) { win.hide(); return; }
  hiding = true;
  win.webContents.send('will-hide');
  fade(win.getOpacity(), 0, 130, () => {
    win.hide();
    if (!clearWin) win.setOpacity(1);
    hiding = false;
  });
}

function toggleWindow() {
  if (isOnDemand()) { setExpanded(!expanded, true); return; }
  if (win.isVisible() && !hiding) hideWindow(); else showWindow();
}
// clique na bandeja / na barra de tarefas: a perda de foco já fechou a janela um instante antes,
// então ignora para o clique funcionar como "alternar" e não reabrir
const justHidden = () => hiding || Date.now() - lastHideAt < 450;

// ---------- IPC ----------
function uniqueFolderName(base) {
  let name = base, i = 2;
  while (store.folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) name = `${base} ${i++}`;
  return name;
}

function registerIpc() {
  ipcMain.handle('state', () => buildState());

  // --- pastas ---
  ipcMain.handle('folder:select', (_e, id) => {
    if (folderById(id)) { store.active = id; saveStore(); }
  });
  ipcMain.handle('folder:create', () => {
    const f = { id: newId(), name: uniqueFolderName('Nova pasta'), icon: 'folder', apps: [] };
    store.folders.push(f);
    store.active = f.id;
    saveStore();
    return f.id;
  });
  // reordenar pastas (Recentes fica sempre em primeiro)
  ipcMain.handle('folder:reorder', (_e, id, to) => {
    const from = store.folders.findIndex((f) => f.id === id);
    if (from < 0 || isSpecial(store.folders[from])) return false;
    const first = store.folders.findIndex((f) => !isSpecial(f));
    const dest = Math.max(first < 0 ? 0 : first, Math.min(store.folders.length - 1, Number(to) | 0));
    if (dest === from) return false;
    const [f] = store.folders.splice(from, 1);
    store.folders.splice(dest, 0, f);
    saveStore();
    return true;
  });
  // guia de boas-vindas: cria as pastas escolhidas e encerra o guia (a primeira fica aberta)
  ipcMain.handle('onboarding:folders', (_e, list) => {
    const made = [];
    for (const it of (Array.isArray(list) ? list : []).slice(0, 12)) {
      const name = String(it && it.name || '').trim().slice(0, 24);
      const icon = /^[a-z0-9-]{1,40}$/.test(String(it && it.icon)) ? it.icon : 'folder';
      if (!name || store.folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) continue;
      const f = { id: newId(), name, icon, apps: [] };
      store.folders.push(f);
      made.push(f.id);
    }
    if (!store.folders.some((f) => !isSpecial(f))) { const f = { id: newId(), name: 'Apps', icon: 'folder', apps: [] }; store.folders.push(f); made.push(f.id); }
    store.onboarded = true;
    if (made.length) store.active = made[0];
    saveStore();
    return made[0] || null;
  });
  ipcMain.handle('onboarding:skip', () => { // só marca como visto (cria uma pasta "Apps" para o app ter onde guardar)
    if (!store.folders.some((f) => !isSpecial(f))) store.folders.push({ id: newId(), name: 'Apps', icon: 'folder', apps: [] });
    store.onboarded = true;
    store.active = (store.folders.find((f) => !isSpecial(f)) || store.folders[0]).id;
    saveStore();
  });
  ipcMain.handle('folder:rename', (_e, id, name) => {
    const f = folderById(id);
    if (!f) return;
    if (isSpecial(f)) return f.name;
    const clean = String(name || '').trim().slice(0, 24);
    if (clean && !store.folders.some((x) => x.id !== id && x.name.toLowerCase() === clean.toLowerCase())) {
      f.name = clean;
      saveStore();
    }
    return f.name;
  });
  ipcMain.handle('folder:icon', (_e, id, icon) => {
    const f = folderById(id);
    if (!f || isSpecial(f) || !/^[a-z0-9-]{1,40}$/.test(String(icon))) return;
    f.icon = icon;
    saveStore();
    return icon;
  });
  ipcMain.handle('folder:delete', (_e, id) => {
    const f = folderById(id);
    if (!f || isSpecial(f) || store.folders.length < 2) return false;
    const i = store.folders.indexOf(f);
    store.folders.splice(i, 1);
    if (store.active === id) store.active = store.folders[Math.max(0, i - 1)].id;
    saveStore();
    return true;
  });

  // --- apps ---
  ipcMain.handle('apps:launch', async (_e, id) => {
    const hit = findApp(id);
    if (!hit) return 'Aplicativo não encontrado';
    if (!hit.app.appId && !fs.existsSync(hit.app.path)) return 'Arquivo não encontrado: ' + hit.app.path;
    // apps da Store/PWA abrem pelo identificador (shell:AppsFolder\...), os demais pelo caminho do arquivo
    const err = await shell.openPath(hit.app.appId ? shellPath(hit.app.appId) : hit.app.path);
    if (!err) { hit.app.lastLaunch = Date.now(); saveStore(); }
    if (!err && store.settings.closeOnBlur) hideWindow();
    return err;
  });

  // plano B do seletor: o explorador de arquivos do Windows (para o que a varredura não encontrou)
  ipcMain.handle('apps:pick', async () => {
    dialogOpen = true;
    try {
      const res = await dialog.showOpenDialog(win, {
        title: 'Adicionar aplicativos',
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: 'Aplicativos e atalhos', extensions: ['exe', 'lnk', 'bat', 'cmd', 'jar'] }],
      });
      return res.canceled ? 0 : addPaths(res.filePaths);
    } finally {
      dialogOpen = false;
      win.focus();
    }
  });

  // apps instalados: lista, ícone sob demanda (a lista é grande) e adicionar vários de uma vez
  ipcMain.handle('apps:installed', async (_e, force) => {
    const list = await listInstalled(!!force);
    const have = new Set(store.folders.flatMap((f) => f.apps.map((a) => a.appId || FILE_ID + a.path).filter(Boolean)));
    const haveLower = new Set([...have].map((x) => x.toLowerCase()));
    return { list: list.map((x) => ({ ...x, added: haveLower.has(x.id.toLowerCase()) })), folder: targetFolder().name };
  });
  ipcMain.handle('apps:installedIcon', (_e, appId) => installedIcon(String(appId || '')));
  ipcMain.handle('apps:addInstalled', (_e, items) => addInstalled(items));

  ipcMain.handle('apps:drop', (_e, paths) => addPaths(paths));

  ipcMain.handle('apps:reorder', (_e, from, to) => {
    if (isSpecial(activeFolder())) return;
    const list = activeFolder().apps;
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const [m] = list.splice(from, 1);
    list.splice(to, 0, m);
    saveStore();
  });

  ipcMain.handle('apps:move', (_e, id, folderId) => {
    const hit = findApp(id);
    const dest = folderById(folderId);
    if (!hit || !dest || isSpecial(dest) || dest === hit.folder) return false;
    hit.folder.apps.splice(hit.folder.apps.indexOf(hit.app), 1);
    dest.apps.push(hit.app);
    saveStore();
    return dest.name;
  });

  ipcMain.handle('apps:rename', (_e, id, name) => {
    const hit = findApp(id);
    if (!hit) return;
    const clean = String(name || '').trim().slice(0, 40);
    if (clean) { hit.app.name = clean; saveStore(); }
    return hit.app.name;
  });

  ipcMain.handle('recent:remove', (_e, id) => {
    const hit = findApp(id);
    if (hit) { delete hit.app.lastLaunch; saveStore(); }
  });
  ipcMain.handle('recent:clear', () => {
    store.folders.forEach((f) => f.apps.forEach((a) => { delete a.lastLaunch; }));
    saveStore();
  });

  // excluir devolve um "instantâneo" para o botão Desfazer
  ipcMain.handle('apps:remove', (_e, id) => {
    const hit = findApp(id);
    if (!hit) return null;
    const index = hit.folder.apps.indexOf(hit.app);
    hit.folder.apps.splice(index, 1);
    saveStore();
    return { folderId: hit.folder.id, index, app: hit.app };
  });
  ipcMain.handle('apps:restore', (_e, snap) => {
    const f = snap && folderById(snap.folderId);
    const a = snap && snap.app;
    if (!f || !a || typeof a.id !== 'string' || typeof a.path !== 'string' || typeof a.name !== 'string') return false;
    f.apps.splice(Math.min(Math.max(0, snap.index | 0), f.apps.length), 0, { id: a.id, name: a.name, path: a.path, ...(typeof a.appId === 'string' ? { appId: a.appId } : {}), ...(a.lastLaunch ? { lastLaunch: Number(a.lastLaunch) } : {}) });
    saveStore();
    return true;
  });

  // o renderer informa o tamanho ideal do conteúdo (largura depende do layout, altura das linhas de apps)
  ipcMain.handle('win:resize', (_e, height, width, opts) => {
    if (isDock()) {
      const wa = dockDisplay().workArea;
      dockContent = {
        w: Math.round(Math.min(Math.max(Number(width) || dockContent.w, 120), wa.width - 2 * DOCK_GAP)),
        h: Math.round(Math.min(Math.max(Number(height) || dockContent.h, 120), wa.height - 2 * DOCK_GAP)),
      };
      // a barra compacta anima o próprio tamanho (instant): a janela, que é invisível ao redor dela, só acompanha
      if (!isBadge()) applyGeometry({ smooth: !(opts && opts.instant) });
      return;
    }
    floatHeight = Math.max(300, Math.min(Math.round(height), 860));
    applyGeometry({ smooth: true }); // muda a altura mantendo o canto superior esquerdo, com animação
  });
  // a janela do menu compacto é maior que a barra (sobra espaço para popovers): o espaço vazio deixa o clique passar
  ipcMain.handle('win:clickthrough', (_e, v) => {
    if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!!v && isDock(), { forward: true });
  });
  // configurações abertas/fechadas: a janela vira "solta" enquanto estiverem abertas e depois volta ao layout escolhido
  ipcMain.handle('ui:settings', (_e, open, section) => {
    if (section) uiSection = String(section).slice(0, 24);
    const o = !!open;
    if (dockStored()) { // menu lateral: janela própria; o menu continua visível (e aberto, se for sob demanda)
      if (o) { openSettingsWindow(); if (onDemandStored()) setExpanded(true); } else closeSettingsWindow();
      return;
    }
    if (o === settingsSession) return;
    settingsSession = o;
    applyNative();
    if (o) floatHeight = Math.max(floatHeight, SETTINGS_CONTENT_H); // já nasce com a altura das configurações: uma animação só
    applyGeometry({ smooth: true, place: o && dockStored() }); // vai (animado) para o lugar salvo da janela solta, ou volta ao menu
  });
  ipcMain.handle('ui:section', (_e, section) => { uiSection = String(section || 'theme').slice(0, 24); });
  // a interface terminou de desenhar: se há uma troca de janela em andamento, é a hora de mostrar a nova
  ipcMain.handle('ui:ready', (e) => {
    if (swap && e.sender === swap.fresh.webContents) swap.finish();
    if (settingsWin && !settingsWin.isDestroyed() && e.sender === settingsWin.webContents) settingsWin.__reveal();
  });
  ipcMain.handle('ui:closeSettings', () => closeSettingsWindow());
  ipcMain.handle('dock:expand', (_e, focus) => setExpanded(true, !!focus));
  ipcMain.handle('dock:collapse', () => setExpanded(false));
  ipcMain.handle('win:hide', () => hideWindow());
  ipcMain.handle('win:center', () => {
    centerOnCursorDisplay();
    if (store.settings.rememberPosition) {
      const [x, y] = win.getPosition();
      store.settings.position = { x: x + winMargin, y: y + winMargin };
      saveStore();
    }
  });

  // --- configurações ---
  const THEMES = Object.keys(THEME_MODE);
  ipcMain.handle('settings:set', (_e, patch) => {
    const s = store.settings;
    const p = patch || {};
    const prevMode = s.layout.mode;
    let movedDisplay = false;
    if (THEMES.includes(p.theme)) {
      s.theme = p.theme;
      // Liquid Glass usa a janela transparente; sair dele volta para o acrílico
      if (!('material' in p)) {
        if (p.theme.includes('glass')) s.material = 'clear';
        else if (s.material === 'clear') s.material = 'acrylic';
      }
    }
    if (['clear', 'acrylic', 'mica', 'none'].includes(p.material)) s.material = p.material;
    if (FONTS.includes(p.font)) s.font = p.font;
    if (p.themeSwap && typeof p.themeSwap === 'object') {
      for (const [k, v] of Object.entries(p.themeSwap)) {
        if (!THEMES.includes(k) || typeof v !== 'boolean') continue;
        if (v) s.themeSwap[k] = true; else delete s.themeSwap[k];
      }
    }
    if (p.radius && typeof p.radius === 'object') {
      const MAX = { general: 200, win: 48, tile: 40, ico: 40, badge: 26, menu: 30 };
      for (const [k, v] of Object.entries(p.radius)) {
        if (!(k in MAX)) continue;
        if (v === null) delete s.radius[k];
        else if (Number.isFinite(Number(v))) s.radius[k] = Math.min(MAX[k], Math.max(0, Math.round(Number(v))));
      }
    }
    if ('appIcon' in p) s.appIcon = p.appIcon === 'auto' || APP_ICONS.some((i) => i.id === p.appIcon) ? p.appIcon : 'auto';
    if ('iconSize' in p) s.iconSize = Math.min(96, Math.max(36, Math.round(Number(p.iconSize) || DEFAULT_SETTINGS.iconSize)));
    if ('fontScale' in p) s.fontScale = Math.round(Math.min(1.4, Math.max(0.8, Number(p.fontScale) || 1)) * 100) / 100;
    if (typeof p.iconBg === 'boolean') s.iconBg = p.iconBg;
    if (p.badge && typeof p.badge === 'object') {
      if ('size' in p.badge) s.badge.size = Math.min(64, Math.max(24, Math.round(Number(p.badge.size) || DEFAULT_SETTINGS.badge.size)));
      if ('opacity' in p.badge) s.badge.opacity = Math.min(100, Math.max(10, Math.round(Number(p.badge.opacity) || DEFAULT_SETTINGS.badge.opacity)));
    }
    if (typeof p.showLabels === 'boolean') s.showLabels = p.showLabels;
    if (p.layout && typeof p.layout === 'object') {
      const L = p.layout;
      if (['float', 'dock'].includes(L.mode)) s.layout.mode = L.mode;
      if (['left', 'right', 'top'].includes(L.edge)) s.layout.edge = L.edge;
      if (['start', 'center', 'end'].includes(L.align)) s.layout.align = L.align;
      if (['fixed', 'ondemand'].includes(L.visibility)) s.layout.visibility = L.visibility;
      if ('display' in L) { s.layout.display = L.display === null ? null : (Number(L.display) || null); movedDisplay = true; }
    }
    if ('opacity' in p) s.opacity = p.opacity === null ? null : Math.min(1, Math.max(0.2, Number(p.opacity) || 0.6));
    for (const k of ['animations', 'rememberPosition', 'pinned', 'closeOnBlur', 'launchAtLogin', 'iconShortcuts']) if (typeof p[k] === 'boolean') s[k] = p[k];
    if (p.rememberPosition === false) s.position = null;
    saveStore();
    const surface = reconcileSettingsSurface();
    applySettings(prevMode);
    if (surface === 'to-window') {
      openSettingsWindow();
      if (onDemandStored()) setExpanded(true);
      if (win && !win.isDestroyed()) win.webContents.send('close-settings-overlay');
    } else if (surface === 'to-overlay' && win && !win.isDestroyed()) {
      win.webContents.send('open-settings-overlay');
    }
    if (movedDisplay && !dockStored()) moveFloatToDisplay(s.layout.display ?? screen.getPrimaryDisplay().id);
    return s;
  });
}

// ---------- ciclo de vida ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (isOnDemand()) { setExpanded(true, true); return; }
    if (justHidden()) return;
    if (win.isVisible() && win.isFocused()) hideWindow(); else showWindow();
  });

  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId(APP_ID); // agrupa na barra de tarefas com o atalho do Taiga
    migrateLegacyData();
    loadStore();
    store.initialized = true;
    saveStore();
    registerIpc();
    createWindow();

    tray = new Tray(nativeImage.createFromPath(windowIconPath())); // o .ico já traz o tamanho certo para a bandeja
    tray.setToolTip('Taiga');
    tray.on('click', () => { if (!justHidden()) toggleWindow(); });
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Abrir Taiga', click: showWindow },
      { type: 'separator' },
      { label: 'Sair', click: () => app.quit() },
    ]));

    globalShortcut.register(GLOBAL_SHORTCUT, toggleWindow);
    // iniciado junto com o Windows: fica na bandeja sem abrir a janela
    if (isDock()) win.once('ready-to-show', () => { applyGeometry(); win.showInactive(); });
    else if (!process.argv.includes('--hidden')) win.once('ready-to-show', showWindow);
  });

  app.on('will-quit', () => globalShortcut.unregisterAll());
  // fica residente na bandeja; só sai por "Sair"
  app.on('window-all-closed', (e) => e.preventDefault());
}
