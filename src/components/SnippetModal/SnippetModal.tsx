import { useState, useEffect } from "react";
import { useTranslation } from "../../i18n/I18nProvider";
import "./SnippetModal.css";

interface Props {
  mode: "add" | "edit";
  initialTitle?: string;
  initialContent?: string;
  onSave: (title: string, content: string) => Promise<void>;
  onClose: () => void;
}

export function SnippetModal({
  mode,
  initialTitle = "",
  initialContent = "",
  onSave,
  onClose,
}: Props) {
  const { t, direction } = useTranslation();
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [saving, setSaving] = useState(false);

  // Sync initial values when the modal re-opens for a different item.
  useEffect(() => {
    setTitle(initialTitle);
    setContent(initialContent);
  }, [initialTitle, initialContent]);

  const isValid = title.trim().length > 0 && content.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || saving) return;
    setSaving(true);
    await onSave(title.trim(), content.trim());
    setSaving(false);
    onClose();
  };

  const heading = mode === "add" ? t("snippet.newTitle") : t("snippet.editTitle");
  const submitLabel = saving ? t("snippet.saving") : mode === "add" ? t("snippet.add") : t("snippet.save");

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <h2 className="modal-title">{heading}</h2>
        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-field">
            <label className="modal-label">{t("snippet.titleLabel")}</label>
            <input
              className="modal-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("snippet.titlePlaceholder")}
              autoFocus
              dir={direction}
            />
          </div>
          <div className="modal-field">
            <label className="modal-label">{t("snippet.contentLabel")}</label>
            <textarea
              className="modal-input modal-textarea"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t("snippet.contentPlaceholder")}
              rows={3}
              dir={direction}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="modal-btn modal-btn-cancel"
              onClick={onClose}
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              className="modal-btn modal-btn-save"
              disabled={!isValid || saving}
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
