import { openUrl } from '@tauri-apps/plugin-opener';
import type { UpdateInfo } from '../../hooks/useUpdateChecker';
import { useTranslation } from '../../i18n/I18nProvider';
import './UpdateBanner.css';

const RELEASES_URL = 'https://github.com/RacheliShayzada/snap-paste/releases/latest';

interface Props {
  update: UpdateInfo;
}

export function UpdateBanner({ update }: Props) {
  const { t } = useTranslation();
  if (!update.isAvailable) return null;

  const handleClick = () => {
    openUrl(RELEASES_URL).catch(() => { /* ignore */ });
  };

  return (
    <button className="update-banner" onClick={handleClick} title={t('update.openReleases')}>
      <span className="update-banner__dot" aria-hidden="true" />
      <span className="update-banner__text">
        {t('update.available')} <bdi dir="ltr">{update.latestVersion}</bdi>
      </span>
      <span className="update-banner__arrow" aria-hidden="true">↗</span>
    </button>
  );
}
