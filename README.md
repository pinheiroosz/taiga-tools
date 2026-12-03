<p align="center"><img src="branding/png/taiga-logo-horizontal-on-light.png" alt="taiga" width="360"></p>

# Taiga

*Suas pastas, como uma floresta organizada.*

Launcher feito com Electron: reúne ZAP, Burp Suite, Wireshark, Nmap (Zenmap), IDEs, navegadores, IAs e outros programas
em pastas, no estilo das pastas do iOS, em vez de lotar a barra de tarefas.

## Recursos

- **Pastas**: Recentes (automática), CyberSec, Database, IDEs, Browsers, IAs e quantas você quiser, cada uma com ícone Lucide.
- **Adicionar apps** por `.exe`/`.lnk`, por uma lista de **apps instalados** (Microsoft Store, PWA e programas do Windows),
  arrastando para a janela ou detectando o que está instalado no Menu Iniciar.
- **Ações do app** pelo botão ⋯ no ícone (Abrir, Renomear, Excluir com desfazer) e menu de contexto das pastas.
- **Layouts**: janela solta (arrastável entre monitores) ou **menu lateral** (esquerda, topo, direita) com alinhamento,
  visibilidade fixa ou sob demanda (um badge com o ícone do app, que sobe para o cabeçalho da barra enquanto o menu expande ao passar o mouse). No menu lateral a interface é uma barra compacta só de ícones.
- **Temas**: Taiga, Taiga Claro, Taiga Glass, Sistema, Escuro, Claro, Neon, Liquid Glass, Glass Claro, Dracula, Nord, Matrix, Pôr do sol.
- **Fontes** embutidas: Poppins Medium (padrão), Manrope, Inter, Outfit, Sora, DM Sans, Plus Jakarta Sans, Space Grotesk, Geist, JetBrains Mono; tamanho do texto ajustável.
- **Ícone do app por tema**: janela, bandeja e atalhos (Menu Iniciar, Área de Trabalho, barra de tarefas) trocam de ícone conforme o tema (automático) ou o que você escolher. O ícone gravado no `.exe` é fixo no Windows.
- Aba **Layout** unificada (monitor, modo, borda, tamanho dos ícones, nomes opcionais); temas com variante de cores invertidas;
  no menu lateral as configurações abrem numa janela própria e o menu segue visível, atualizando em tempo real.
- Cantos arredondados configuráveis (geral e por nível: janela, apps, ícones, badge, menus); os ajustes numéricos têm botão "padrão"; opção de ocultar o fundo atrás dos ícones.
- Janela sempre transparente, com cantos arredondados e sem sombra do sistema; Acrílico e Mica são um visual translúcido (sem desfoque do Windows).
- **Adicionar apps** por um único seletor: apps da Store, PWAs, programas do Windows, atalhos (Menu Iniciar e Área de Trabalho) e executáveis das pastas de programas, com busca e filtros. Arrastar arquivos para a janela continua funcionando.
- Mais de 90 ícones para as pastas, em grupos (segurança, rede, comunicação, mídia, finanças...).
- Animações, abrir com o Windows, atalho global `Ctrl+Alt+S`.

## Identidade

| Cor | Hex |
|---|---|
| Taiga Night | `#0B3A33` |
| Pine | `#17604F` |
| Spruce | `#2FA67F` |
| Mint | `#8FE3C0` |
| Frost | `#E4F4EC` |

Tipografia: **Poppins Medium**. As camadas do pinheiro representam os níveis de pastas.
O pacote completo (logos, ícones, badge, `.ico`) está em [`branding/`](branding/); o app usa `build/icon.ico` (executável, instalador e bandeja)
e `src/assets/` (marca na barra, logo em Atalhos e Dicas e badge do menu lateral).

## Desenvolvimento

Requer Node.js 20+.

```powershell
npm install
npm start          # roda o app
npm run dist       # gera o instalador em dist\ (Windows, NSIS)
npm run release    # sobe a versão, gera o instalador, faz commit + tag e publica a Release no GitHub (veja scripts/release.js)
npm run icons      # regenera src\icons.js (ícones Lucide usados)
```

Os dados do usuário ficam em `%APPDATA%\Taiga\taiga.json`. Na primeira execução o Taiga copia as pastas e configurações
de `%APPDATA%\arsenal\arsenal.json` (nome antigo do app), se existirem.

## Estrutura

```
src/main.js        processo principal: janela, layouts, pastas, ícones, IPC
src/preload.js     ponte segura entre o main e a interface (window.taiga)
src/renderer.js    interface (pastas, grade, popovers, configurações)
src/styles.css     layout e componentes
src/themes.css     variáveis de cada tema
src/fonts.css      fontes embutidas (src/fonts/*.woff2)
src/icons.js       GERADO por scripts/build-icons.js (Lucide)
src/assets/        marca Taiga (SVG) e prévias dos ícones por tema
src/shortcuts.js   troca o ícone dos atalhos do Taiga
build/             ícones do executável/instalador (icon.ico) e por tema (icons/*.ico)
branding/          pacote de marca completo
scripts/           geração de ícones
```

## Licenças de terceiros

- Ícones: [Lucide](https://lucide.dev) (ISC).
- Fontes: pacotes [Fontsource](https://fontsource.org), todas sob a SIL Open Font License.
