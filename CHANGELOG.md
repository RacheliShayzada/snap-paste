# Changelog

All notable changes to **snap-paste** are documented here.
This project follows [Semantic Versioning](https://semver.org/).

---

## [0.4.0] - 2026-12-27

### ✨ Added

- **Saved image snippets** — import PNG, JPEG, BMP, or WebP files, give them a title, and keep them alongside text snippets in the same searchable list.
- **Image paste** — click an image snippet or select it with the keyboard to paste it into the previously active application.
- **Image storage details** — Settings shows the number of saved image files and their actual disk usage, including thumbnails, against the 250 MiB storage limit. The display is available in English and Hebrew and includes a refresh action.
- **Image previews** — compact thumbnails load on demand and are released when no longer needed.

### 🔒 Changed

- Image files and thumbnails are kept under the app's data directory. Snippet storage contains image IDs and metadata, not image bytes or base64 data.
- Image imports are validated and bounded: source file up to 20 MiB, normalized image up to 24 MiB, dimensions up to 8192 pixels per side and 16 megapixels, and 250 MiB total saved-image storage.
- Identical images share stored assets. Replacing or deleting a snippet removes assets only when no remaining snippet references them; orphaned managed files are reconciled on startup.
- Image and text snippets share drag-and-drop ordering, keyboard navigation, search, dark/light themes, and the English/Hebrew RTL/LTR interface.
- Removed automatic clipboard image capture and its Settings toggle. Images are saved only when the user explicitly imports them.
- Existing text snippets remain compatible. The retired clipboard-history preference is removed from saved settings during migration.

---

## [0.3.0] - 2026-06-21

### ✨ Added

- **Full keyboard navigation** — use `↑` / `↓` to cycle through snippets, `Enter` to paste the selected item, and `Escape` to close search or hide the window. The active row scrolls into view automatically.
- Keyboard-highlight and mouse-hover states use the same visual treatment.

### 🔧 Changed

- Keyboard handlers use stable refs to avoid stale state and are disabled while Settings or a modal is open.

---

## [0.2.0] - 2026-06-21

### ✨ Added

- **Drag-and-drop reordering** — reorder snippets with a dedicated grip handle; order is saved immediately.
- **Light mode** — switch between dark and light themes, with the choice persisted across restarts.
- **Update checker** — check GitHub releases on launch and show a notice when a newer version is available.
- **Empty state** — show a prompt when the snippet list is empty.

### 🐛 Fixed

- The first snippet's options menu now opens downward to avoid being clipped.
- Fresh installs start with a single clean example snippet.

---

## [0.1.0] - 2026-06-17

### 🎉 Initial MVP

- Create, edit, and delete named text snippets.
- Click a snippet to paste it at the previous cursor position.
- Open the launcher with a configurable global hotkey; keep it running in the background when its window is closed.
- Search snippets by title or content.
- Choose an accent theme and optionally launch the app at Windows startup.
- Persist snippets and settings between app launches.
