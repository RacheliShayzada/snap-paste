use std::{
    fs::{self, File, OpenOptions},
    io::{self, Cursor, Read, Write},
    path::{Path, PathBuf},
    sync::{atomic::{AtomicU64, Ordering}, Mutex},
    thread,
    time::Duration,
};

use arboard::{Clipboard, ImageData};
use image::{codecs::png::PngEncoder, ColorType, ImageEncoder, RgbaImage};
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, State};

const MAX_SOURCE_BYTES: u64 = 20 * 1024 * 1024;
const MAX_PNG_BYTES: u64 = 24 * 1024 * 1024;
const MAX_THUMB_BYTES: u64 = 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 250 * 1024 * 1024;
const MAX_DIMENSION: u32 = 8192;
const MAX_PIXELS: u64 = 16_000_000;
const MAX_DECODE_ALLOC: u64 = MAX_PIXELS * 8;
static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Debug, Serialize)]
pub struct SavedImage {
    pub id: String,
    pub width: u32,
    pub height: u32,
    pub size: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedImagesUsage {
    pub image_count: usize,
    pub used_bytes: u64,
    pub max_bytes: u64,
}

pub struct SavedImages(Mutex<Result<PathBuf, String>>);

impl SavedImages {
    pub fn new(path: Result<PathBuf, String>) -> Self {
        Self(Mutex::new(path.map(|path| path.join("snippets-images"))))
    }

    fn with_root<T>(&self, f: impl FnOnce(&Path) -> Result<T, String>) -> Result<T, String> {
        let guard = self.0.lock().map_err(|_| "Saved image store lock poisoned".to_string())?;
        f(guard.as_ref().map_err(Clone::clone)?)
    }
}

fn valid_id(id: &str) -> bool {
    id.len() == 64 && id.bytes().all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c))
}

fn valid_dimensions(width: u32, height: u32) -> bool {
    width > 0 && height > 0 && width <= MAX_DIMENSION && height <= MAX_DIMENSION
        && u64::from(width) * u64::from(height) <= MAX_PIXELS
}

fn asset_paths(root: &Path, id: &str) -> (PathBuf, PathBuf) {
    (root.join(format!("{id}.png")), root.join(format!("{id}.thumb.png")))
}

fn regular_file_size(path: &Path) -> Option<u64> {
    let metadata = fs::symlink_metadata(path).ok()?;
    if metadata.file_type().is_file() { Some(metadata.len()) } else { None }
}

fn bounded_read(path: &Path, max: u64, message: &str) -> Result<Vec<u8>, String> {
    let before = fs::symlink_metadata(path).map_err(|e| format!("Could not inspect image file: {e}"))?;
    if !before.file_type().is_file() {
        return Err("Selected image must be a regular file (symbolic links are not accepted)".into());
    }
    if before.len() == 0 || before.len() > max { return Err(message.into()); }
    let file = File::open(path).map_err(|e| format!("Could not open image file: {e}"))?;
    let opened = file.metadata().map_err(|e| format!("Could not inspect opened image: {e}"))?;
    if !opened.is_file() || opened.len() != before.len() {
        return Err("Selected image changed while it was being opened".into());
    }
    let capacity = usize::try_from(before.len()).map_err(|_| message.to_string())?;
    let mut bytes = Vec::new();
    bytes.try_reserve_exact(capacity).map_err(|_| "Not enough memory to read selected image".to_string())?;
    file.take(max + 1).read_to_end(&mut bytes).map_err(|e| format!("Could not read selected image: {e}"))?;
    if bytes.is_empty() || bytes.len() as u64 > max { return Err(message.into()); }
    Ok(bytes)
}

struct LimitedWriter { bytes: Vec<u8>, max: usize }
impl Write for LimitedWriter {
    fn write(&mut self, chunk: &[u8]) -> io::Result<usize> {
        if chunk.len() > self.max.saturating_sub(self.bytes.len()) {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "encoded PNG exceeds size limit"));
        }
        self.bytes.extend_from_slice(chunk);
        Ok(chunk.len())
    }
    fn flush(&mut self) -> io::Result<()> { Ok(()) }
}

fn encode_png(image: &RgbaImage, max: u64) -> Result<Vec<u8>, String> {
    let mut writer = LimitedWriter { bytes: Vec::new(), max: max as usize };
    PngEncoder::new(&mut writer)
        .write_image(image.as_raw(), image.width(), image.height(), ColorType::Rgba8.into())
        .map_err(|e| format!("Could not encode normalized PNG: {e}"))?;
    Ok(writer.bytes)
}

struct PreparedImage { metadata: SavedImage, png: Vec<u8>, thumbnail: Vec<u8> }

fn normalize_image(source: &[u8]) -> Result<PreparedImage, String> {
    if source.is_empty() || source.len() as u64 > MAX_SOURCE_BYTES {
        return Err("Selected image exceeds the 20 MiB source-file limit".into());
    }
    // Guess format from file contents, not its extension. Set decoder limits before decode.
    let mut reader = image::ImageReader::new(Cursor::new(source))
        .with_guessed_format()
        .map_err(|e| format!("Could not identify image format: {e}"))?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_DIMENSION);
    limits.max_image_height = Some(MAX_DIMENSION);
    limits.max_alloc = Some(MAX_DECODE_ALLOC);
    reader.limits(limits);
    let decoded = reader.decode().map_err(|e| format!("Unsupported or invalid image (PNG, JPEG, BMP, and WebP are supported): {e}"))?;
    let (width, height) = (decoded.width(), decoded.height());
    if !valid_dimensions(width, height) {
        return Err("Image dimensions exceed the limit of 8192 pixels per side or 16 megapixels".into());
    }
    let rgba = decoded.into_rgba8();
    let png = encode_png(&rgba, MAX_PNG_BYTES)?;
    let thumb_image = image::imageops::thumbnail(&rgba, 256, 256);
    let thumbnail = encode_png(&thumb_image, MAX_THUMB_BYTES)
        .map_err(|e| format!("Thumbnail exceeds the 1 MiB limit: {e}"))?;
    let id = format!("{:x}", Sha256::digest(&png));
    Ok(PreparedImage { metadata: SavedImage { id, width, height, size: png.len() as u64 }, png, thumbnail })
}

// Write a unique sibling file and rename only after all bytes have reached disk.
fn atomic_write(root: &Path, target: &Path, bytes: &[u8]) -> Result<(), String> {
    for _ in 0..16 {
        let n = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
        let temp = root.join(format!(".saved-image-{}-{n}.tmp", std::process::id()));
        match OpenOptions::new().write(true).create_new(true).open(&temp) {
            Ok(mut file) => {
                let result = (|| -> io::Result<()> {
                    file.write_all(bytes)?;
                    file.sync_all()?;
                    drop(file);
                    if target.exists() { fs::remove_file(target)?; }
                    fs::rename(&temp, target)
                })();
                if result.is_err() { let _ = fs::remove_file(&temp); }
                return result.map_err(|e| format!("Could not save image asset: {e}"));
            }
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(format!("Could not create temporary image asset: {e}")),
        }
    }
    Err("Could not allocate a unique temporary image filename".into())
}

fn remove_asset(path: &Path) -> Result<(), String> {
    match fs::symlink_metadata(path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("Could not inspect image asset: {e}")),
        Ok(metadata) if metadata.file_type().is_file() || metadata.file_type().is_symlink() =>
            fs::remove_file(path).map_err(|e| format!("Could not remove image asset: {e}")),
        Ok(_) => Err("Refusing to remove a non-file image asset".into()),
    }
}

fn managed_asset_id(name: &str) -> Option<(&str, bool)> {
    if let Some(id) = name.strip_suffix(".thumb.png") { return valid_id(id).then_some((id, true)); }
    let id = name.strip_suffix(".png")?;
    valid_id(id).then_some((id, false))
}

fn stored_total(root: &Path) -> Result<u64, String> {
    let mut total = 0u64;
    for entry in fs::read_dir(root).map_err(|e| format!("Could not inspect saved image store: {e}"))? {
        let entry = entry.map_err(|e| format!("Could not inspect saved image store: {e}"))?;
        if managed_asset_id(&entry.file_name().to_string_lossy()).is_some() && entry.file_type().map_err(|e| e.to_string())?.is_file() {
            total = total.saturating_add(entry.metadata().map_err(|e| e.to_string())?.len());
        }
    }
    Ok(total)
}

fn read_usage(root: &Path) -> Result<SavedImagesUsage, String> {
    if !root.exists() {
        return Ok(SavedImagesUsage { image_count: 0, used_bytes: 0, max_bytes: MAX_TOTAL_BYTES });
    }
    let mut image_ids = std::collections::HashSet::new();
    let mut used_bytes = 0u64;
    for entry in fs::read_dir(root).map_err(|e| format!("Could not inspect saved image store: {e}"))? {
        let entry = entry.map_err(|e| format!("Could not inspect saved image store: {e}"))?;
        let name = entry.file_name();
        let name = name.to_string_lossy();
        let Some((id, is_thumbnail)) = managed_asset_id(&name) else { continue; };
        if !entry.file_type().map_err(|e| e.to_string())?.is_file() { continue; }
        used_bytes = used_bytes.saturating_add(entry.metadata().map_err(|e| e.to_string())?.len());
        if !is_thumbnail { image_ids.insert(id.to_string()); }
    }
    Ok(SavedImagesUsage { image_count: image_ids.len(), used_bytes, max_bytes: MAX_TOTAL_BYTES })
}

fn import_from_path(root: &Path, path: &Path) -> Result<SavedImage, String> {
    fs::create_dir_all(root).map_err(|e| format!("Could not create saved image store: {e}"))?;
    let source = bounded_read(path, MAX_SOURCE_BYTES, "Selected image exceeds the 20 MiB source-file limit")?;
    let prepared = normalize_image(&source)?;
    let (png_path, thumb_path) = asset_paths(root, &prepared.metadata.id);
    let existing_png = regular_file_size(&png_path).unwrap_or(0);
    let existing_thumb = regular_file_size(&thumb_path).unwrap_or(0);
    if existing_png == prepared.png.len() as u64 && existing_thumb == prepared.thumbnail.len() as u64 { return Ok(prepared.metadata); }
    let used = stored_total(root)?.saturating_sub(existing_png).saturating_sub(existing_thumb);
    let incoming = prepared.png.len() as u64 + prepared.thumbnail.len() as u64;
    if incoming > MAX_TOTAL_BYTES || used.saturating_add(incoming) > MAX_TOTAL_BYTES {
        return Err("Saved image storage limit reached (250 MiB). Delete saved images before importing more.".into());
    }
    if existing_png != 0 { remove_asset(&png_path)?; }
    if existing_thumb != 0 { remove_asset(&thumb_path)?; }
    atomic_write(root, &png_path, &prepared.png)?;
    if let Err(error) = atomic_write(root, &thumb_path, &prepared.thumbnail) {
        let _ = remove_asset(&png_path);
        return Err(error);
    }
    Ok(prepared.metadata)
}

fn read_thumbnail(root: &Path, id: &str) -> Result<Vec<u8>, String> {
    if !valid_id(id) { return Err("Invalid saved image id".into()); }
    bounded_read(&asset_paths(root, id).1, MAX_THUMB_BYTES, "Saved image thumbnail exceeds its 1 MiB limit")
}

fn paste_to_clipboard(root: &Path, id: &str) -> Result<(), String> {
    if !valid_id(id) { return Err("Invalid saved image id".into()); }
    let bytes = bounded_read(&asset_paths(root, id).0, MAX_PNG_BYTES, "Saved PNG exceeds the 24 MiB limit")?;
    let mut reader = image::ImageReader::with_format(Cursor::new(bytes), image::ImageFormat::Png);
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_DIMENSION);
    limits.max_image_height = Some(MAX_DIMENSION);
    limits.max_alloc = Some(MAX_DECODE_ALLOC);
    reader.limits(limits);
    let decoded = reader.decode().map_err(|e| format!("Could not decode saved PNG: {e}"))?;
    if !valid_dimensions(decoded.width(), decoded.height()) { return Err("Saved PNG dimensions exceed image limits".into()); }
    let rgba = decoded.into_rgba8();
    let data = ImageData { width: rgba.width() as usize, height: rgba.height() as usize, bytes: rgba.into_raw().into() };
    Clipboard::new().map_err(|e| format!("Could not open clipboard: {e}"))?
        .set_image(data).map_err(|e| format!("Could not write image clipboard: {e}"))
}

#[tauri::command]
pub fn import_saved_image(state: State<'_, SavedImages>, path: String) -> Result<SavedImage, String> {
    state.with_root(|root| import_from_path(root, Path::new(&path)))
}

#[tauri::command]
pub fn get_saved_image_thumbnail(state: State<'_, SavedImages>, id: String) -> Result<Vec<u8>, String> {
    state.with_root(|root| read_thumbnail(root, &id))
}

#[tauri::command]
pub fn get_saved_images_usage(state: State<'_, SavedImages>) -> Result<SavedImagesUsage, String> {
    state.with_root(read_usage)
}

#[tauri::command]
pub fn reconcile_saved_images(state: State<'_, SavedImages>, referenced_ids: Vec<String>) -> Result<(), String> {
    let keep: std::collections::HashSet<String> = referenced_ids.into_iter().filter(|id| valid_id(id)).collect();
    state.with_root(|root| {
        fs::create_dir_all(root).map_err(|e| format!("Could not create saved image store: {e}"))?;
        for entry in fs::read_dir(root).map_err(|e| format!("Could not inspect saved image store: {e}"))? {
            let entry = entry.map_err(|e| format!("Could not inspect saved image store: {e}"))?;
            if let Some((id, _)) = managed_asset_id(&entry.file_name().to_string_lossy()) {
                if !keep.contains(id) { remove_asset(&entry.path())?; }
            }
        }
        Ok(())
    })
}

#[tauri::command]
pub async fn paste_saved_image(app: AppHandle, id: String) -> Result<(), String> {
    if !valid_id(&id) { return Err("Invalid saved image id".into()); }
    let prev_hwnd = *app.state::<super::PrevForeground>().0.lock().map_err(|_| "Foreground lock poisoned")?;
    if let Some(window) = app.get_webview_window("main") { window.hide().map_err(|e| e.to_string())?; }
    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let state = app.state::<SavedImages>();
        state.with_root(|root| paste_to_clipboard(root, &id))?;
        thread::sleep(Duration::from_millis(100));
        #[cfg(target_os = "windows")]
        {
            use windows_sys::Win32::UI::WindowsAndMessaging::SetForegroundWindow;
            if prev_hwnd != 0 { unsafe { SetForegroundWindow(prev_hwnd); } }
        }
        #[cfg(not(target_os = "windows"))]
        let _ = prev_hwnd;
        thread::sleep(Duration::from_millis(50));
        #[cfg(target_os = "windows")]
        { let _ = super::send_ctrl_v(); }
        Ok(())
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TestDir(PathBuf);

    impl TestDir {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!("snap-paste-saved-images-{}-{}", std::process::id(), TEMP_COUNTER.fetch_add(1, Ordering::Relaxed)));
            fs::create_dir(&path).unwrap(); Self(path)
        }
    }

    impl Drop for TestDir { fn drop(&mut self) { let _ = fs::remove_dir_all(&self.0); } }

    fn source_png() -> Vec<u8> {
        encode_png(&RgbaImage::from_raw(2, 1, vec![10, 20, 30, 255, 40, 50, 60, 255]).unwrap(), MAX_PNG_BYTES).unwrap()
    }

    #[test]
    fn imports_normalized_png_deduplicates_by_content_and_thumbnail_is_small() {
        let dir = TestDir::new(); let root = dir.0.join("snippets-images");
        let source = dir.0.join("misleading.jpg"); fs::write(&source, source_png()).unwrap();
        let first = import_from_path(&root, &source).unwrap();
        let second = import_from_path(&root, &source).unwrap();
        assert_eq!(first.id, second.id); assert_eq!((first.width, first.height), (2, 1));
        assert_eq!(first.size, regular_file_size(&asset_paths(&root, &first.id).0).unwrap());
        assert!(read_thumbnail(&root, &first.id).unwrap().len() as u64 <= MAX_THUMB_BYTES);
    }

    #[test]
    fn bounds_input_and_rejects_non_files_and_traversal() {
        assert!(valid_id(&"a".repeat(64))); assert!(!valid_id("../index.json"));
        let dir = TestDir::new(); let folder = dir.0.join("folder"); fs::create_dir(&folder).unwrap();
        assert!(bounded_read(&folder, MAX_SOURCE_BYTES, "too big").is_err());
        let empty = dir.0.join("empty.png"); fs::write(&empty, []).unwrap();
        assert!(bounded_read(&empty, MAX_SOURCE_BYTES, "too big").is_err());
        assert!(normalize_image(&vec![0; MAX_SOURCE_BYTES as usize + 1]).is_err());
    }

    #[test]
    fn cleanup_targets_only_managed_assets_when_requested() {
        let dir = TestDir::new(); let root = dir.0.join("snippets-images"); let source = dir.0.join("source.png");
        fs::write(&source, source_png()).unwrap(); let saved = import_from_path(&root, &source).unwrap();
        let unrelated = root.join("unrelated.txt"); fs::write(&unrelated, b"keep").unwrap();
        let usage = read_usage(&root).unwrap();
        assert_eq!(usage.image_count, 1);
        assert_eq!(usage.used_bytes, regular_file_size(&asset_paths(&root, &saved.id).0).unwrap()
            + regular_file_size(&asset_paths(&root, &saved.id).1).unwrap());
        assert!(asset_paths(&root, &saved.id).0.exists());
        for entry in fs::read_dir(&root).unwrap() {
            let entry = entry.unwrap();
            if let Some((id, _)) = managed_asset_id(&entry.file_name().to_string_lossy()) {
                if id != saved.id { remove_asset(&entry.path()).unwrap(); }
            }
        }
        assert!(asset_paths(&root, &saved.id).0.exists()); assert!(unrelated.exists());
        for entry in fs::read_dir(&root).unwrap() {
            let entry = entry.unwrap(); if managed_asset_id(&entry.file_name().to_string_lossy()).is_some() { remove_asset(&entry.path()).unwrap(); }
        }
        assert!(!asset_paths(&root, &saved.id).0.exists()); assert!(unrelated.exists());
    }

    #[test]
    fn enforces_dimension_bounds() {
        assert!(valid_dimensions(4000, 4000)); assert!(!valid_dimensions(8193, 1));
        assert!(!valid_dimensions(4001, 4000));
    }
}
