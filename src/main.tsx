import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { useSettings } from "./hooks/useSettings";
import { I18nProvider } from "./i18n/I18nProvider";
import "@fontsource/heebo/hebrew-400.css";
import "@fontsource/heebo/hebrew-500.css";
import "@fontsource/heebo/hebrew-600.css";
import "@fontsource/heebo/hebrew-700.css";

function AppRoot() {
  const settingsApi = useSettings();

  return (
    <I18nProvider language={settingsApi.settings.language} onLanguageChange={settingsApi.setLanguage}>
      <App settingsApi={settingsApi} />
    </I18nProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <AppRoot />
  </React.StrictMode>,
);
