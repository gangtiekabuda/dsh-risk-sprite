import type {} from "@deepseek-ai/dsh-client-ui-sidebar/client";
import type {
  PropsLocale,
  PropsRuntime,
} from "@deepseek-ai/dsh-client-ui-slots";
import type { Translator } from "./client.js";
import { translator, type Language } from "./locales.js";
import {
  displayControls,
  useDisplayPreferences,
  type PetSize,
  type PetDisplayMode,
} from "./display-preferences.js";

export function DisplaySettings({ t }: { t: Translator }) {
  const display = useDisplayPreferences();
  return (
    <section className="rs-display-settings" aria-label={t("displaySettings")}>
      <b>{t("displaySettings")}</b>
      <label>
        {t("language")}
        <select
          aria-label={t("language")}
          value={display.language}
          onChange={(event) =>
            displayControls.setLanguage(event.target.value as Language)
          }
        >
          <option value="en">English</option>
          <option value="zh">简体中文</option>
        </select>
      </label>
      <label>
        {t("petSize")}
        <select
          aria-label={t("petSize")}
          value={display.size}
          onChange={(event) =>
            displayControls.setSize(event.target.value as PetSize)
          }
        >
          <option value="mini">{t("sizeMini")}</option>
          <option value="small">{t("sizeSmall")}</option>
          <option value="standard">{t("sizeStandard")}</option>
        </select>
      </label>
      <label>
        {t("displayMode")}
        <select
          aria-label={t("displayMode")}
          value={display.mode}
          onChange={(event) =>
            displayControls.setMode(event.target.value as PetDisplayMode)
          }
        >
          <option value="pet">{t("modePet")}</option>
          <option value="minimized">{t("modeMinimized")}</option>
          <option value="hidden">{t("modeHidden")}</option>
        </select>
      </label>
      <p>{t("restoreHint")}</p>
    </section>
  );
}
export function DisplaySettingsEntry({
  wide,
  t,
}: {
  wide: boolean;
  t: Translator;
}) {
  return (
    <button
      className="rs-sidebar-launcher"
      onClick={() => displayControls.showSettings()}
      title={t("displaySettingsEntry")}
      aria-label={t("displaySettingsEntry")}
    >
      <span aria-hidden="true">≈</span>
      {wide && <span>{t("petName")}</span>}
    </button>
  );
}
type SidebarProps = PropsRuntime<"sidebar.footer.action"> &
  PropsLocale<"risk-sprite">;
export function SidebarDisplayAction({ wide }: SidebarProps) {
  const display = useDisplayPreferences();
  return <DisplaySettingsEntry wide={wide} t={translator(display.language)} />;
}
