import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "../../i18n/I18nProvider";
import type { ImageSnippet } from "../../types/snippet";
import "./SnippetModal.css";

interface SavedImageMetadata {
  id: string;
  width: number;
  height: number;
  size: number;
}

type SnippetKind = "text" | "image";

interface Props {
  mode: "add" | "edit";
  initialTitle?: string;
  initialContent?: string;
  initialType?: SnippetKind;
  initialImage?: ImageSnippet;
  onSave: (title: string, content: string, type: SnippetKind, image?: SavedImageMetadata) => Promise<void>;
  onDiscardImage: () => Promise<void>;
  onClose: () => void;
}

function ImagePreview({ imageId }: { imageId: string }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    let objectUrl: string | undefined;
    invoke<number[]>("get_saved_image_thumbnail", { id: imageId }).then((bytes) => {
      if (!mounted) return;
      objectUrl = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "image/png" }));
      setUrl(objectUrl);
    }).catch(() => { if (mounted) setFailed(true); });
    return () => {
      mounted = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageId]);

  return url
    ? <img className="modal-image-preview" src={url} alt={t("images.previewAlt")} />
    : <div className="modal-image-preview modal-image-preview--empty" role="img" aria-label={failed ? t("images.thumbnailError") : t("images.previewLoading")} />;
}

function describeImportError(error: unknown, t: ReturnType<typeof useTranslation>["t"]): string {
  const message = String(error).toLowerCase();
  if (message.includes("20 mib") || message.includes("source-file limit")) return t("images.sourceTooLarge");
  if (message.includes("24 mib") || message.includes("encoded png")) return t("images.normalizedTooLarge");
  if (message.includes("dimension") || message.includes("megapixel") || message.includes("8192")) return t("images.dimensionsTooLarge");
  if (message.includes("250 mib") || message.includes("storage limit")) return t("images.storageFull");
  if (message.includes("unsupported") || message.includes("identify image")) return t("images.unsupported");
  return t("images.importError");
}

export function SnippetModal({
  mode,
  initialTitle = "",
  initialContent = "",
  initialType = "text",
  initialImage,
  onSave,
  onDiscardImage,
  onClose,
}: Props) {
  const { t, direction } = useTranslation();
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [type, setType] = useState<SnippetKind>(initialType);
  const [image, setImage] = useState<SavedImageMetadata | undefined>(initialImage ? {
    id: initialImage.imageId, width: initialImage.width, height: initialImage.height, size: initialImage.size,
  } : undefined);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const imageRef = useRef(image);
  const discardRef = useRef(onDiscardImage);
  imageRef.current = image;
  discardRef.current = onDiscardImage;

  useEffect(() => {
    setTitle(initialTitle);
    setContent(initialContent);
    setType(initialType);
    const nextImage = initialImage ? {
      id: initialImage.imageId, width: initialImage.width, height: initialImage.height, size: initialImage.size,
    } : undefined;
    setImage(nextImage);
    imageRef.current = nextImage;
  }, [initialTitle, initialContent, initialType, initialImage]);

  useEffect(() => () => {
    if (imageRef.current) void discardRef.current().catch((cleanupError) => console.warn("[snippet modal] image cleanup:", cleanupError));
  }, []);

  const isValid = title.trim().length > 0 && (type === "image" ? !!image : content.trim().length > 0);

  const chooseImage = async () => {
    setError("");
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: t("images.fileType"), extensions: ["png", "jpg", "jpeg", "bmp", "webp"] }],
      });
      if (!selected || Array.isArray(selected)) return;
      setImporting(true);
      await onDiscardImage();
      const imported = await invoke<SavedImageMetadata>("import_saved_image", { path: selected });
      setImage(imported);
      imageRef.current = imported;
    } catch (importError) {
      console.error("[snippet modal] import image:", importError);
      setError(describeImportError(importError, t));
    } finally {
      setImporting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValid || saving || importing) return;
    setSaving(true);
    setError("");
    try {
      await onSave(title.trim(), content.trim(), type, image);
      onClose();
    } catch (saveError) {
      console.error("[snippet modal] save:", saveError);
      setError(type === "image" ? describeImportError(saveError, t) : t("snippet.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const heading = mode === "add" ? t("snippet.newTitle") : t("snippet.editTitle");
  const submitLabel = saving ? t("snippet.saving") : mode === "add" ? t("snippet.add") : t("snippet.save");

  return (
    <div className="modal-overlay" onClick={() => { if (!saving && !importing) onClose(); }}>
      <div className="modal-box" onClick={(event) => event.stopPropagation()}>
        <h2 className="modal-title">{heading}</h2>
        <form onSubmit={handleSubmit} noValidate>
          {mode === "add" && (
            <div className="modal-field">
              <span className="modal-label">{t("snippet.kindLabel")}</span>
              <div className="modal-kind-options" role="group" aria-label={t("snippet.kindLabel")}>
                {(["text", "image"] as const).map((kind) => (
                  <button key={kind} type="button" className={`modal-kind-option${type === kind ? " modal-kind-option--active" : ""}`} onClick={() => { setType(kind); setError(""); }}>
                    {t(kind === "text" ? "snippet.textKind" : "snippet.imageKind")}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="modal-field">
            <label className="modal-label" htmlFor="snippet-title">{t("snippet.titleLabel")}</label>
            <input
              id="snippet-title"
              className="modal-input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t("snippet.titlePlaceholder")}
              autoFocus
              dir={direction}
            />
          </div>
          {type === "text" ? (
            <div className="modal-field">
              <label className="modal-label" htmlFor="snippet-content">{t("snippet.contentLabel")}</label>
              <textarea
                id="snippet-content"
                className="modal-input modal-textarea"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder={t("snippet.contentPlaceholder")}
                rows={3}
                dir={direction}
              />
            </div>
          ) : (
            <div className="modal-field">
              <span className="modal-label">{t("images.fileLabel")}</span>
              <p className="modal-image-limits">{t("images.importLimits")}</p>
              {image && <div className="modal-image-selected"><ImagePreview imageId={image.id} /><span dir="ltr">{image.width} × {image.height} · {(image.size / (1024 * 1024)).toFixed(1)} MiB</span></div>}
              <button type="button" className="modal-btn modal-image-choose" onClick={() => void chooseImage()} disabled={importing || saving}>
                {importing ? t("images.importing") : image ? t("images.replace") : t("images.choose")}
              </button>
            </div>
          )}
          {error && <p className="modal-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="modal-btn modal-btn-cancel" onClick={onClose} disabled={saving || importing}>{t("common.cancel")}</button>
            <button type="submit" className="modal-btn modal-btn-save" disabled={!isValid || saving || importing}>{submitLabel}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
