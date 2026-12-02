# Arsenal

Launcher de ferramentas feito com Electron: reúne ZAP, Burp Suite, Wireshark, Nmap (Zenmap) e outros programas
em pastas, no estilo das pastas do iOS, em vez de lotar a barra de tarefas.

## Recursos

- **Pastas**: Recentes (automática), CyberSec, Database, IDEs, Browsers, IAs e quantas você quiser, cada uma com ícone Lucide.
- **Adicionar apps** por `.exe`/`.lnk`, arrastando para a janela ou detectando o que está instalado no Menu Iniciar.
- **Popover de ações** ao passar o mouse num app (Abrir, Renomear, Excluir) e menu de contexto de pastas.
- **Layouts**: janela solta (arrastável entre monitores) ou **menu lateral** (esquerda, topo, direita) com alinhamento,
  visibilidade fixa ou sob demanda (badge que expande ao passar o mouse). No menu lateral a interface é uma barra compacta só de ícones.
- **Temas**: Sistema, Escuro, Claro, Neon, Liquid Glass (janela transparente), Glass Claro, Dracula, Nord, Matrix, Pôr do sol.
- **Fontes** embutidas (Manrope, Inter, Outfit, Sora, DM Sans, Plus Jakarta Sans, Space Grotesk, Geist, JetBrains Mono).
- Tamanho dos ícones, nomes opcionais, animações, abrir com o Windows, atalho global `Ctrl+Alt+S`.

## Desenvolvimento

Requer Node.js 20+.

```powershell
npm install
npm start          # roda o app
npm run dist       # gera o instalador em dist\ (Windows, NSIS)
npm run icon       # regenera build\icon.png
npm run icons      # regenera src\icons.js (ícones Lucide usados)
```

Os dados do usuário ficam em `%APPDATA%\arsenal\arsenal.json`.

## Estrutura

```
src/main.js        processo principal: janela, layouts, pastas, ícones, IPC
src/preload.js     ponte segura entre o main e a interface
src/renderer.js    interface (pastas, grade, popovers, configurações)
src/styles.css     layout e componentes
src/themes.css     variáveis de cada tema
src/fonts.css      fontes embutidas (src/fonts/*.woff2)
src/icons.js       GERADO por scripts/build-icons.js (Lucide)
scripts/           geração de ícones
```

## Licenças de terceiros

- Ícones: [Lucide](https://lucide.dev) (ISC).
- Fontes: pacotes [Fontsource](https://fontsource.org), todas sob a SIL Open Font License.
