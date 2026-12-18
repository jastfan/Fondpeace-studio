<div id="fondpeace-studio-logo" align="center">
   <br />
   <img src="./icons/fondpeace_1024.png" alt="FondPeace Studio Logo" width="180" />
   <h1>FondPeace Studio</h1>
   <h3>AI-Native Open-Source Code Editor with FondPeace Built-In</h3>
   <p>
      20 Autonomous Specialist Agents &bull; Manager + Assistant Orchestration &bull; GitHub &amp; <code>AGENTS.md</code> Non-Duplicate Scout &bull; Local Model Hub (LM Studio &amp; Ollama) &bull; Zero Telemetry
   </p>
</div>

<p align="center">
   <a href="#features">Features</a> &bull;
   <a href="#download-install">Download &amp; Install</a> &bull;
   <a href="#shortcuts">Shortcuts &amp; UI</a> &bull;
   <a href="#desktop-agents">Desktop Python Agents</a> &bull;
   <a href="#ecosystem-repos">Repositories</a> &bull;
   <a href="#build">Build from Source</a> &bull;
   <a href="#license">License</a>
</p>

<p align="center">
   <img src="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/fondpeace-demo.gif" alt="FondPeace Studio Live Demo Walkthrough" width="100%" />
</p>

## Live Showcase (Intro &bull; Setup &bull; Beyond Coding &bull; Local AI &amp; 20 Agents)

| Welcome Intro &amp; 20-Agent Office | 60-Second How to Setup Guide |
| :---: | :---: |
| <a href="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-00-intro.png"><img src="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-00-intro.png" alt="FondPeace Intro & 20-Agent Team Overview" width="420" /></a> | <a href="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-05-how-to-setup.png"><img src="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-05-how-to-setup.png" alt="How to Setup FondPeace in 3 Steps" width="420" /></a> |
| **Beyond Coding: Research, Scraping, SQL &amp; Docs** | **20 Specialist Agents &amp; Live IDE Orchestration** |
| <a href="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-06-beyond-coding.png"><img src="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-06-beyond-coding.png" alt="Beyond Coding AI Office Workflows" width="420" /></a> | <a href="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-studio-agents.png"><img src="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-studio-agents.png" alt="FondPeace Studio 20 Specialist Agents" width="420" /></a> |
| **Offline Local Models (Ollama / GGUF) + 27 APIs** | **Autonomous GitHub &amp; `AGENTS.md` Scout** |
| <a href="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-local-api-models.png"><img src="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-local-api-models.png" alt="Local Ollama, LM Studio, GGUF & 27 APIs" width="420" /></a> | <a href="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-github-scout.png"><img src="https://raw.githubusercontent.com/jastfan/Fondpeace/master/assets/demo-github-scout.png" alt="Autonomous GitHub & AGENTS.md Scout" width="420" /></a> |

---

## <a id="features"></a>What Is FondPeace Studio?

**FondPeace Studio** is a clean, MIT-licensed desktop AI coding IDE built on upstream open-source VS Code + VSCodium build architecture with Microsoft telemetry removed and **FondPeace** (`fondpeace.fondpeace-agent`) pre-integrated:

- **20 Autonomous Specialist Agents (`~/Desktop/FondPeace/*.py` & `.json`):** Includes **Manager (Coordinator)**, **Manager's Assistant**, **GitHub & Repo Scout**, **Coder**, **Cross-Folder Navigator**, **Web Scraper**, **UI Designer**, **Debugger**, **Tester**, **Security Auditor**, **DevOps/CI**, **SQL**, **Performance Optimizer**, and **Self-Improver**.
- **GitHub & `AGENTS.md` Non-Duplicate Scout:** Automatically scans public repositories, inspects `AGENTS.md`, `CLAUDE.md`, `SKILL.md`, `mcp.json`, CI workflows, and `.env.example` schemas without repeating already-seen repositories or exposing live credentials.
- **Local Access Modes (`local-read-auto`):** Allows read/search/outline discovery seamlessly across local project folders while blocking OS/credential paths (`.ssh`, `.aws`, `.gnupg`, `.env*`, browser profiles) and requiring explicit confirmation for deletes or risky commands.
- **Integrated Local Model Hub (`Ctrl+Shift+M`):** Browse Hugging Face GGUF models, verify RAM/VRAM compatibility, auto-filter/bundle `mmproj`, pull into Ollama, or load directly into LM Studio / 9Router alongside 20+ cloud providers.
- **Clean Extension Marketplace:** Configured for [Open VSX](https://open-vsx.org/) plus pre-bundled **FondPeace** extension search and full **Settings / Theme / Keymap** import from VS Code or Cursor.

---

## <a id="download-install"></a>Download & Install

1. **Windows 10 / 11 Installer & Portable ZIP:** Download `FondPeace StudioUserSetup-x64-*.exe` (or `FondPeace Studio-win32-x64-*.zip`) from **[GitHub Releases](https://github.com/jastfan/Fondpeace-studio/releases/latest)**.
2. **Run Setup:** Installs cleanly to `%LOCALAPPDATA%\Programs\FondPeace Studio\FondPeace Studio.exe` with Desktop & Start Menu shortcuts (all 20 AI agents pre-bundled!).
3. **Already Using VS Code, Cursor, or VSCodium?** Install the standalone **FondPeace Extension** directly via PowerShell (no marketplace login needed):
   ```powershell
   irm https://raw.githubusercontent.com/jastfan/Fondpeace/master/scripts/install.ps1 | iex
   ```
   Or download **[`fondpeace-agent.vsix`](https://github.com/jastfan/Fondpeace/releases/latest/download/fondpeace-agent.vsix)** manually -> inside VS Code press **`Ctrl+Shift+X`** -> **`...`** -> **Install from VSIX...** *(Note: on Windows, do not double-click `.vsix` in Explorer, as Explorer opens Visual Studio Installer instead of VS Code).*

---

## <a id="shortcuts"></a>Quick Access & Keyboard Shortcuts

| Location / Shortcut | Action |
| --- | --- |
| `Ctrl+L` | Open / focus **FondPeace** right AI Chat sidebar |
| `Ctrl+I` | Open full-tab **FondPeace Workspace** (Composer, Review, Graph, Improve) |
| `Ctrl+Shift+M` | Open **Model Hub** (LM Studio, Ollama, Hugging Face GGUF) |
| `Ctrl+K` | Inline Diff Edit on selection |
| Left Activity Bar -> **`FP`** | Open all **20 Specialist Agent Cards**, Workspace Explorer & Sync |
| Top-Right Editor Sparkle (`&#10022;`) / Bottom Status Bar **`FondPeace`** | Open **FondPeace Quick Hub** (Launch Role, Scout, Manager Brief, Shortcuts) |

---

## <a id="desktop-agents"></a>Runnable Desktop Python Agents (`~/Desktop/FondPeace`)

FondPeace automatically syncs executable `.py` and `.json` files for every specialist into `~/Desktop/FondPeace/`:

```bash
python ~/Desktop/FondPeace/coder.py --info
python ~/Desktop/FondPeace/github_scout.py --scout "AGENTS.md mcp server"
python ~/Desktop/FondPeace/coder.py "Inspect routing bug" --workspace /path/to/repo
```

Add custom `<my_agent>.py` (`AGENT_SPEC = {...}`) or `<my_agent>.json` files (`"custom": true`) to share new roles across every workspace and FondPeace Studio window automatically.

---

## <a id="ecosystem-repos"></a>Companion Repository Architecture

| Repository | Responsibility |
| --- | --- |
| **FondPeace Studio (`jastfan/Fondpeace-studio`)** | Full IDE branding, `product.json` (Open VSX gallery, `.fondpeace-studio`, `fondpeace://`), Windows/macOS/Linux installers, upstream VS Code build patches |
| **FondPeace Extension (`jastfan/Fondpeace`)** | Standalone `.vsix` extension, TypeScript workbench integration, Python multi-agent sidecar (`desktop_agent_runner.py`), VS Marketplace & Open VSX CI |

---

## <a id="build"></a>Build from Source

Full cross-platform build instructions are documented in [`docs/howto-build.md`](./docs/howto-build.md), powered by `.github/workflows/ci-build-windows.yml`, `ci-build-linux.yml`, and `ci-build-macos.yml`.

### Quick Local Packaging Notes
- Put your extension checkout or bundled build into `src/stable/extensions/fondpeace-agent/` (when present, `prepare_vscode.sh` / CI packages it straight into FondPeace Studio resources).
- Trigger GitHub Actions **CI - Build - Windows** workflow for full signed/packaged UserSetup `.exe` + portable `.zip` artifacts.

---

## <a id="license"></a>License & Upstream Attribution

- Built on MIT-licensed [Microsoft Visual Studio Code OSS](https://github.com/microsoft/vscode) and [VSCodium](https://github.com/VSCodium/vscodium) build tooling with proprietary telemetry disabled.
- Licensed under [MIT](./LICENSE).
