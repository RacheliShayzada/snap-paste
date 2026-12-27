<div align="center">

# ⚡ snap-paste

<p align="center"><img src="./assets/snap-paste-logo.svg" width="128" height="128" alt="Snap-Paste Logo"></p>

**A blazing-fast clipboard snippet launcher for Windows — built for developers who paste the same things every single day.**

[![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Rust](https://img.shields.io/badge/Rust-CE422B?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

![Platform](https://img.shields.io/badge/Platform-Windows-0078D4?style=flat-square&logo=windows&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-a78bfa?style=flat-square)
![Version](https://img.shields.io/badge/Version-0.4.0-22c55e?style=flat-square)

</div>

---

## 🧠 The Story Behind It

Windows has a built-in clipboard history (`Win+V`) — but it's a mess.  
It fills up with **temporary copies**, has zero organization, and zero automation.

As a Software Engineer, I found myself constantly retyping the same commands, links, greetings, and code snippets dozens of times a day. I wanted something better:

> A **dedicated, permanent, lightning-fast vault** for the snippets I actually use — that pastes directly at my cursor in a single snap.

So I built **snap-paste**: a minimal, always-available desktop launcher that lives in the background, appears on a global hotkey, and disappears the moment you click a snippet — automatically pasting it wherever your cursor was.

---

## ✨ Features

| Feature | Description |
|---|---|
| ⚡ **Auto-Paste** | Click a snippet → window hides → text is pasted at your cursor. No Ctrl+V needed. |
| ✏️ **Full CRUD** | Add, edit, and delete your snippets with a clean modal UI. |
| ↕️ **Drag & Drop** | Reorder snippets instantly by dragging the grip handle on each row. |
| 🔍 **Smart Search** | Real-time filtering by title or content with a toggleable search bar. |
| ⌨️ **Global Hotkey** | Summon snap-paste from **anywhere** with a configurable system-wide shortcut. |
| 🎨 **Theme Accents** | Choose from 4 accent colors: Lavender, Teal, Coral, and Slate. |
| ☀️ **Light Mode** | Toggle between Light and Dark themes — persisted across restarts. |
| 🔔 **Live Updates** | Automatically checks GitHub releases on launch and notifies you when a new version is out. |
| 🚀 **Launch on Startup** | Optionally start with Windows so it's always ready. |
| 🔒 **Background Running** | Pressing X hides the window — the process stays alive, ready for your next hotkey. |
| 💾 **Persistent Storage** | All snippets and settings survive app restarts via native app-data storage. |
| 🖼️ **Image Snippets** | Import and label reusable images; image and text snippets share one searchable, reorderable list and paste directly at your cursor. |

---

## 🛠️ Tech Stack

**snap-paste** is a native Windows desktop app powered by **Tauri v2** — combining a Rust backend with a React frontend, compiled into a single lightweight executable.

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 18 + TypeScript | UI, state management, snippet interactions |
| **Styling** | CSS Custom Properties | Dark/light theming with runtime accent color switching |
| **Backend** | Rust (Tauri v2) | Window management, global shortcuts, native paste |
| **Clipboard** | `arboard` (Rust) | Reliable cross-process clipboard writes on Windows |
| **Paste Simulation** | `windows-sys` Win32 `SendInput` | Simulates `Ctrl+V` using native VK codes — the only method apps reliably recognize |
| **Drag & Drop** | `@hello-pangea/dnd` | Accessible, smooth snippet reordering with keyboard and pointer support |
| **Persistence** | `tauri-plugin-store` | JSON-based storage in `AppData` for snippets and settings |
| **Global Shortcuts** | `tauri-plugin-global-shortcut` | System-wide hotkey registration managed from Rust |
| **Autostart** | `tauri-plugin-autostart` | Windows Registry launch-on-startup integration |
| **External Links** | `tauri-plugin-opener` | Opens URLs (e.g. release page) in the system default browser |

### Adding a language

1. Add `src/i18n/locales/<code>.ts` with translations keyed like `en.ts`. TypeScript checks keys against English; omitted keys automatically fall back to English.
2. Register the locale’s native name and text direction in `src/i18n/config.ts`. The Settings language selector updates automatically.

> **Why Win32 `SendInput` instead of a library?**  
> Most clipboard libraries (including `enigo`) use `KEYEVENTF_UNICODE` to send characters — which apps treat as raw text input, **not** a paste command. `SendInput` with `VK_CONTROL + VK_V` is the only approach that triggers the actual paste shortcut in every app.

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) ≥ 18
- [Rust](https://rustup.rs) (stable toolchain)
- [Tauri v2 prerequisites](https://tauri.app/start/prerequisites/) for Windows

### Installation

```bash
# Clone the repository
git clone https://github.com/RacheliShayzada/snap-paste.git
cd snap-paste

# Install JS dependencies
npm install
```

### Development

```bash
npm run tauri dev
```

This starts the Vite dev server and the Tauri process with hot-reload. A native window will open.

### Production Build

```bash
npm run tauri build
```

Outputs a standalone `.exe` installer to `src-tauri/target/release/bundle/`.

> **🛡️ Windows SmartScreen Warning**  
> Because snap-paste is open-source and not code-signed with a paid certificate, Windows SmartScreen may show a blue warning dialog on first install.  
> This is expected. Click **More info** → **Run anyway** to proceed. The source code is fully auditable on GitHub.

---

## 🎮 How to Use

1. **Launch** snap-paste — it starts minimized or visible depending on your settings.
2. **Press your global hotkey** (default: `Ctrl+Shift+Space`) from any app.
3. The snap-paste window **instantly appears** with focus ready for keyboard input.
4. **Select a snippet** — click it directly, or press `↓` / `↑` to highlight a row and `Enter` to paste. Text and saved images are automatically pasted at your cursor.
5. Press `Esc` to dismiss the window without pasting, or **`X`** to hide back to background.

### ⚙️ Settings

Open Settings from the gear icon (`⚙`) in the header:

- **Color Mode** — toggle between Dark and Light theme.
- **Accent Color** — switch the UI accent between Lavender, Teal, Coral, or Slate.
- **Global Hotkey** — pick from 5 predefined system-wide shortcuts.
- **Launch on Startup** — toggle automatic start with Windows.
- **Add image snippets** — press `+`, choose the Image snippet type, select an image, and give it a title. PNG, JPEG, BMP, and WebP are supported. Image files and compact thumbnails are stored under the app data directory; snippet JSON contains only metadata and an image ID, not image bytes. Source files are capped at 20 MiB, normalized images at 24 MiB, dimensions at 8192 pixels per side/16 megapixels, and total saved assets at 250 MiB. Deleting an image snippet removes its image assets when no other snippet references them.
- **Image storage** — Settings shows the saved-image count and actual disk usage, including thumbnails, with a refresh button.

Image snippets are explicitly imported; Snap Paste does not monitor or capture the system clipboard. Saved images may contain sensitive information and remain on disk until the associated snippet is deleted.

---

## 🏗️ Architecture Notes

### Why the HWND is captured in Rust, not JS

When a global shortcut fires, snap-paste needs to remember **which window was active** so it can restore focus and paste into it. This HWND must be captured at the **exact moment the key is pressed**.

If captured after a JS↔Rust IPC round-trip, Windows has already activated the WebView2 process and `GetForegroundWindow()` returns snap-paste's own window — causing paste to fail. The handler runs entirely in Rust so the HWND is saved with zero delay.

---

## 📁 Project Structure

```
snap-paste/
├── src/                        # React frontend
│   ├── components/
│   │   ├── SnippetItem/        # Row with drag handle and kebab edit/delete menu
│   │   ├── SnippetList/        # Drag-and-drop scrollable snippet list
│   │   ├── SnippetModal/       # Add/edit modal
│   │   ├── SettingsView/       # Settings panel (theme, mode, hotkey, startup)
│   │   └── UpdateBanner/       # Update available chip (GitHub releases check)
│   ├── hooks/
│   │   ├── useSnippets.ts      # CRUD + store persistence + reorder
│   │   ├── useSettings.ts      # Theme, mode, hotkey, autostart management
│   │   └── useUpdateChecker.ts # GitHub releases API polling
│   ├── i18n/
│   │   ├── config.ts           # Locale registry and language metadata
│   │   ├── I18nProvider.tsx    # Typed translations and document direction
│   │   └── locales/            # English and Hebrew dictionaries
│   ├── types/
│   │   ├── snippet.ts
│   │   └── settings.ts         # Theme defs, hotkey options, ColorMode, defaults
│   └── utils/
│       └── paste.ts            # Calls hide_and_paste Tauri command
└── src-tauri/                  # Rust backend
    └── src/
        └── lib.rs              # Commands: hide_and_paste, set_hotkey, show_window
```

---

<div align="center">

---

Built with ❤️ by **Racheli Shayzada**

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Racheli_Shayzada-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/racheli-shayzada-1b7b72369/)

*Software Engineer — turning daily friction into elegant tools.*

</div>

## 📸 App Preview

<details>
<summary><b>🔍 Click to expand screenshots and features</b></summary>
<br />

<p align="center">
  <img src="https://github.com/user-attachments/assets/236567b4-07b9-4bb2-b7c9-ba6e5e694165" width="450" alt="Main Interface" />
  <br /><em>Main Interface with Snippets List</em>
</p>

<hr />

<p align="center">
  <img src="https://github.com/user-attachments/assets/ffb2c06a-7ae8-42f4-ae66-0537fa8db1fe" width="450" alt="Light Mode" />
  <br /><em>Brand New Light Mode Support</em>
</p>

<hr />

<p align="center">
  <img src="https://github.com/user-attachments/assets/652b4bea-3027-4d59-98f9-c11320720855" width="450" alt="Drag & Drop" />
  <br /><em>Drag & Drop Reordering via Grab Handles</em>
</p>

<hr />

<p align="center">
  <img src="https://github.com/user-attachments/assets/35722522-5532-43b8-b900-3bd02038747b" width="450" alt="Settings View" />
  <br /><em>Configurable Settings & Hotkeys</em>
</p>

</details>
