<p align="center"><img src="branding/png/taiga-logo-horizontal-on-light.png" alt="taiga" width="360"></p>

# Taiga

*Suas pastas, como uma floresta organizada.*

Launcher para Windows feito com Electron: reúne seus aplicativos, atalhos e sites em pastas, no estilo das pastas do iOS,
em vez de lotar a barra de tarefas.

## Recursos

- **Guia de boas-vindas** no primeiro acesso: você escolhe as pastas sugeridas (Browsers, Chat, Mail, IAs, IDEs, Database, CyberSec)
  ou cria as suas, e adiciona seu primeiro app. Nada é criado automaticamente.
- **Pastas** com ícone próprio (mais de 90 ícones Lucide, em grupos), além de **Recentes** (automática). Dá para renomear, trocar o ícone
  e **reordenar arrastando** as abas.
- **Adicionar apps** por um único seletor com busca e filtros: apps da Microsoft Store, PWAs, programas do Windows, atalhos (Menu Iniciar e
  Área de Trabalho) e executáveis das pastas de programas. Também dá para escolher pelo explorador de arquivos ("Procurar…") ou arrastar
  arquivos para a janela. Os apps também se reordenam arrastando.
- **Ações do app** pelo botão ⋯ no ícone (Abrir, Renomear, Excluir com desfazer) e menu de contexto das pastas.
- **Layouts**: janela solta (arrastável entre monitores) ou **menu lateral** (esquerda, topo, direita) com alinhamento,
  visibilidade fixa ou sob demanda (um badge com o ícone do app, que sobe para o cabeçalho da barra enquanto o menu expande ao passar o mouse).
  O badge (menu recolhido) tem tamanho, raio dos cantos e opacidade em repouso ajustáveis, para não atrapalhar os apps que ele cobre.
  No menu lateral a interface é uma barra compacta só de ícones e as configurações abrem numa janela própria, com o menu atualizando em tempo real.
- **Temas**: Taiga, Taiga Claro, Taiga Glass, Sistema, Escuro, Claro, Neon, Liquid Glass, Glass Claro, Dracula, Nord, Matrix, Pôr do sol,
  cada um com uma variante de cores invertidas.
- **Aparência**: fontes embutidas (Poppins Medium é a padrão), tamanho do texto e dos ícones, opacidade, cantos arredondados por nível
  (geral, janela, apps, ícones, badge, menus) e opção de ocultar o fundo atrás dos ícones. Os ajustes numéricos têm botão "padrão".
- **Janela** transparente, com cantos arredondados e sem sombra do sistema; Acrílico e Mica são um visual translúcido (sem desfoque do Windows).
- **Ícone do app por tema**: janela, bandeja e atalhos (Menu Iniciar, Área de Trabalho, barra de tarefas) trocam de ícone conforme o tema
  (automático) ou o que você escolher. O ícone gravado no `.exe` é fixo no Windows.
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
