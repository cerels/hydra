import { useCallback, useContext } from "react";
import { useTranslation } from "react-i18next";

import { settingsContext } from "@renderer/context";
import { useAppSelector } from "@renderer/hooks";
import type { LinuxLaunchSettings } from "@types";

import {
  LinuxLaunchCards,
  useLinuxLaunchSettings,
} from "../game-details/modals/game-options-modal/linux-launch/linux-launch-section";

function LinuxLaunchDefaultsCards({
  initial,
}: Readonly<{ initial: LinuxLaunchSettings }>) {
  const { updateUserPreferences } = useContext(settingsContext);
  const save = useCallback(
    async (next: LinuxLaunchSettings) => {
      await updateUserPreferences({ linuxLaunchDefaults: next });
    },
    [updateUserPreferences]
  );
  const { settings, onChange } = useLinuxLaunchSettings(initial, save);

  return <LinuxLaunchCards settings={settings} onChange={onChange} />;
}

/** App-wide defaults for games without their own Proton launch options. */
export function LinuxLaunchDefaults() {
  const { t } = useTranslation("settings");
  const loaded = useAppSelector(
    (state) => state.userPreferences.value !== null
  );
  const defaults = useAppSelector(
    (state) => state.userPreferences.value?.linuxLaunchDefaults ?? null
  );

  if (window.electron.platform !== "linux" || !loaded) return null;

  return (
    <div className="settings-context-compatibility__section linux-launch-section">
      <h3>
        {t("linux_launch_defaults_title", {
          defaultValue: "Default Proton launch options",
        })}
      </h3>
      <p className="linux-launch-section__hint">
        {t("linux_launch_defaults_description", {
          defaultValue:
            "Used by every game that has no launch options of its own. A game's own options replace these completely.",
        })}
      </p>
      <LinuxLaunchDefaultsCards initial={defaults ?? {}} />
    </div>
  );
}
