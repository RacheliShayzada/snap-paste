import { THEMES, HOTKEY_OPTIONS } from '../../types/settings';
import type { AppSettings, ThemeId, ColorMode } from '../../types/settings';
import { useTranslation } from '../../i18n/I18nProvider';
import type { TranslationKey } from '../../i18n/config';
import './SettingsView.css';

const themeTranslationKeys: Record<ThemeId, TranslationKey> = {
  lavender: 'settings.themeLavender',
  teal: 'settings.themeTeal',
  coral: 'settings.themeCoral',
  slate: 'settings.themeSlate',
};

interface Props {
  settings: AppSettings;
  onColorChange: (c: ThemeId) => void;
  onHotkeyChange: (h: string) => void;
  onStartupChange: (enabled: boolean) => void;
  onModeChange: (mode: ColorMode) => void;
  onBack: () => void;
}

export function SettingsView({ settings, onColorChange, onHotkeyChange, onStartupChange, onModeChange, onBack }: Props) {
  const { t, language, setLanguage, supportedLanguages } = useTranslation();

  return (
    <div className="settings-view">
      <header className="settings-header">
        <button className="settings-back" onClick={onBack} title={t('common.back')} aria-label={t('common.back')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <h1 className="settings-title">{t('settings.title')}</h1>
      </header>

      <div className="settings-body">
        {/* Language options are registered centrally; adding a locale adds it here automatically. */}
        <section className="settings-section">
          <label className="settings-section-label" htmlFor="language-select">{t('settings.language')}</label>
          <select
            id="language-select"
            className="settings-select"
            value={language}
            onChange={(event) => setLanguage(event.target.value as typeof language)}
          >
            {supportedLanguages.map((option) => (
              <option key={option.code} value={option.code}>{option.nativeName}</option>
            ))}
          </select>
        </section>

        {/* ── Color Mode ── */}
        <section className="settings-section">
          <p className="settings-section-label">{t('settings.colorMode')}</p>
          <div className="mode-options">
            {(['dark', 'light'] as const).map((mode) => (
              <label
                key={mode}
                className={`mode-option${settings.colorMode === mode ? ' mode-option--active' : ''}`}
              >
                <input
                  type="radio"
                  name="colorMode"
                  value={mode}
                  checked={settings.colorMode === mode}
                  onChange={() => onModeChange(mode)}
                />
                {mode === 'dark' ? t('settings.darkMode') : t('settings.lightMode')}
              </label>
            ))}
          </div>
        </section>

        {/* ── Accent Color ── */}
        <section className="settings-section">
          <p className="settings-section-label">{t('settings.accentColor')}</p>
          <div className="theme-palette">
            {(Object.values(THEMES) as typeof THEMES[ThemeId][]).map((theme) => (
              <button
                key={theme.id}
                className={`theme-swatch${settings.accentColor === theme.id ? ' theme-swatch--active' : ''}`}
                style={{ '--swatch-color': theme.accent } as React.CSSProperties}
                onClick={() => onColorChange(theme.id)}
                title={t(themeTranslationKeys[theme.id])}
                aria-label={t(themeTranslationKeys[theme.id])}
              />
            ))}
          </div>
          <p className="settings-hint">
            {t(themeTranslationKeys[settings.accentColor])}
          </p>
        </section>

        {/* ── Global Hotkey ── */}
        <section className="settings-section">
          <label className="settings-section-label" htmlFor="hotkey-select">{t('settings.globalHotkey')}</label>
          <select
            id="hotkey-select"
            className="settings-select"
            dir="ltr"
            value={settings.hotkey}
            onChange={(e) => onHotkeyChange(e.target.value)}
          >
            {HOTKEY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.shortcut}>{opt.label}</option>
            ))}
          </select>
          <p className="settings-hint">{t('settings.hotkeyHint')}</p>
        </section>

        {/* ── Launch on Startup ── */}
        <section className="settings-section">
          <label className="settings-toggle-row">
            <div>
              <p className="settings-section-label" style={{ marginBottom: 2 }}>{t('settings.launchOnStartup')}</p>
              <p className="settings-hint" style={{ marginTop: 0 }}>{t('settings.startupHint')}</p>
            </div>
            <button
              className={`toggle-switch${settings.launchOnStartup ? ' toggle-switch--on' : ''}`}
              onClick={() => onStartupChange(!settings.launchOnStartup)}
              role="switch"
              aria-checked={settings.launchOnStartup}
            >
              <span className="toggle-thumb" />
            </button>
          </label>
        </section>
      </div>
    </div>
  );
}
