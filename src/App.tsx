import { useState, useRef, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { SnippetList } from "./components/SnippetList/SnippetList";
import { SnippetModal } from "./components/SnippetModal/SnippetModal.tsx";
import { SettingsView } from "./components/SettingsView/SettingsView";
import { handleItemClick } from "./utils/paste";
import { useSnippets } from "./hooks/useSnippets";
import type { useSettings } from "./hooks/useSettings";
import { useUpdateChecker } from "./hooks/useUpdateChecker";
import { UpdateBanner } from "./components/UpdateBanner/UpdateBanner";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import type { SnippetItem } from "./types/snippet";
import { useTranslation } from "./i18n/I18nProvider";
import "./App.css";

const SearchIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const SettingsIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

type ModalState =
  | null
  | { mode: "add" }
  | { mode: "edit"; item: SnippetItem };

interface AppProps {
  settingsApi: ReturnType<typeof useSettings>;
}

function App({ settingsApi }: AppProps) {
  const { snippets, ready: snippetsReady, addSnippet, addImageSnippet, editSnippet, editImageSnippet, deleteSnippet, reorderSnippets, reconcileImageAssets } = useSnippets();
  const { settings, setAccentColor, setHotkey, setLaunchOnStartup, setColorMode } = settingsApi;
  const { t, direction } = useTranslation();
  const updateInfo = useUpdateChecker();
  const [modal, setModal] = useState<ModalState>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pasteError, setPasteError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchRef = useRef<HTMLInputElement>(null);

  // Auto-focus the input whenever the search bar opens.
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const toggleSearch = () => {
    if (searchOpen) {
      setSearchQuery("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
    }
  };

  const filtered = searchQuery.trim()
    ? snippets.filter(
        (s) =>
          s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (s.type === "text" && s.content.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : snippets;

  // Stable refs — updated every render so the keyboard handler never reads
  // stale values from its closure without needing to re-register.
  const filteredRef = useRef(filtered);
  filteredRef.current = filtered;
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const searchOpenRef = useRef(searchOpen);
  searchOpenRef.current = searchOpen;

  // Reset highlighted row whenever the search query changes.
  useEffect(() => { setActiveIndex(-1); }, [searchQuery]);

  // Global keyboard navigation:
  //   ArrowDown / ArrowUp — cycle through the filtered list (with wrap)
  //   Enter               — paste the currently highlighted snippet
  //   Escape              — close search bar, or hide the window
  useEffect(() => {
    if (settingsOpen || modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const items = filteredRef.current;
      if (e.key === 'ArrowDown') {
        if (!items.length) return;
        e.preventDefault();
        setActiveIndex(i => i < 0 ? 0 : (i + 1) % items.length);
      } else if (e.key === 'ArrowUp') {
        if (!items.length) return;
        e.preventDefault();
        setActiveIndex(i => i <= 0 ? items.length - 1 : i - 1);
      } else if (e.key === 'Enter') {
        const idx = activeIndexRef.current;
        if (idx >= 0 && idx < items.length) {
          e.preventDefault();
          void pasteSnippet(items[idx]);
        }
      } else if (e.key === 'Escape') {
        if (searchOpenRef.current) {
          setSearchQuery('');
          setSearchOpen(false);
        } else {
          getCurrentWebviewWindow().hide().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, modal]);

  const pasteSnippet = async (item: SnippetItem) => {
    if (item.type === "text") {
      handleItemClick(item.content);
      return;
    }
    setPasteError(false);
    try {
      await invoke("paste_saved_image", { id: item.imageId });
    } catch (error) {
      console.error("[app] paste saved image:", error);
      setPasteError(true);
      try {
        const window = getCurrentWebviewWindow();
        await window.show();
        await window.setFocus();
      } catch (windowError) {
        console.error("[app] restoring window after image paste error:", windowError);
      }
    }
  };

  const handleSave = async (title: string, content: string, type: "text" | "image", image?: { id: string; width: number; height: number; size: number }) => {
    if (modal?.mode === "add") {
      if (type === "image") {
        if (!image) throw new Error("Choose an image before saving");
        await addImageSnippet(title, image);
      } else {
        await addSnippet(title, content);
      }
    } else if (modal?.mode === "edit") {
      if (modal.item.type === "image") {
        if (image && image.id !== modal.item.imageId) await editImageSnippet(modal.item.id, title, image);
        else await editSnippet(modal.item.id, title);
      } else {
        await editSnippet(modal.item.id, title, content);
      }
    }
  };

  return (
    <main className="container">
      {settingsOpen ? (
        <SettingsView
          settings={settings}
          onColorChange={setAccentColor}
          onHotkeyChange={setHotkey}
          onStartupChange={setLaunchOnStartup}
          onModeChange={setColorMode}
          onBack={() => setSettingsOpen(false)}
        />
      ) : (
        <>
          <header className="app-header">
            <button className="icon-btn" onClick={() => setModal({ mode: "add" })} title={t('main.addSnippet')} aria-label={t('main.addSnippet')} disabled={!snippetsReady}>
              +
            </button>
            <h1 className="app-title">{t('common.appName')}</h1>
            <button
              className={`icon-btn ${searchOpen ? "icon-btn--active" : ""}`}
              onClick={toggleSearch}
              title={t('main.search')}
              aria-label={t('main.search')}
            >
              <SearchIcon />
            </button>
            <button
              className={`icon-btn ${settingsOpen ? "icon-btn--active" : ""}`}
              onClick={() => { setSearchOpen(false); setSearchQuery(""); setSettingsOpen(true); }}
              title={t('main.settings')}
              aria-label={t('main.settings')}
            >
              <SettingsIcon />
            </button>
          </header>

          {updateInfo && <UpdateBanner update={updateInfo} />}
          {pasteError && <p className="search-empty" role="alert">{t("images.pasteError")}</p>}

          {searchOpen && (
            <div className="search-row">
              <span className="search-row-icon"><SearchIcon /></span>
              <input
                ref={searchRef}
                className="search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('main.searchPlaceholder')}
                aria-label={t('main.search')}
                dir={direction}
              />
            </div>
          )}

          {filtered.length === 0 && searchQuery.trim() ? (
            <p className="search-empty">{t('main.noSearchResults', { query: searchQuery })}</p>
          ) : filtered.length === 0 ? (
            <p className="search-empty">{t('main.noSnippets')}</p>
          ) : (
            <SnippetList
              items={filtered}
              activeIndex={activeIndex}
              onItemClick={(item) => { if (snippetsReady) void pasteSnippet(item); }}
              onEdit={(item) => { if (snippetsReady) setModal({ mode: "edit", item }); }}
              onDelete={(id) => { if (snippetsReady) void deleteSnippet(id); }}
              onReorder={!snippetsReady || searchQuery.trim() ? undefined : reorderSnippets}
            />
          )}
        </>
      )}

      {modal && (
        <SnippetModal
          mode={modal.mode}
          initialTitle={modal.mode === "edit" ? modal.item.title : ""}
          initialContent={modal.mode === "edit" && modal.item.type === "text" ? modal.item.content : ""}
          initialType={modal.mode === "edit" ? modal.item.type : "text"}
          initialImage={modal.mode === "edit" && modal.item.type === "image" ? modal.item : undefined}
          onSave={handleSave}
          onDiscardImage={reconcileImageAssets}
          onClose={() => setModal(null)}
        />
      )}
    </main>
  );
}

export default App;
