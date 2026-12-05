import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useToast } from "@renderer/hooks";
import { detectLinuxProtonFamily } from "@shared";
import type { LibraryGame, LinuxLaunchSettings } from "@types";

import { AdvancedCard } from "./advanced-card";
import { EnvVariablesCard } from "./env-variables-card";
import { GamescopeCard } from "./gamescope-card";
import { ProtonOptionsCard } from "./proton-options-card";
import { WrappersCard } from "./wrappers-card";

import "./linux-launch-section.scss";

export interface LinuxLaunchCardProps {
  settings: LinuxLaunchSettings;
  onChange: (patch: Partial<LinuxLaunchSettings>) => Promise<void>;
}

interface LinuxLaunchSectionProps {
  game: LibraryGame;
  /** Name of the Proton build the game will launch with. */
  protonName?: string | null;
  onSaved: () => void;
}

/**
 * Heroic-style launch tuning for games Hydra runs through Proton. Rendered
 * only inside the Linux-only Compatibility category of the game options.
 */
export function LinuxLaunchSection({
  game,
  protonName,
  onSaved,
}: Readonly<LinuxLaunchSectionProps>) {
  const { t } = useTranslation("game_details");
  const { showErrorToast } = useToast();
  const [settings, setSettings] = useState<LinuxLaunchSettings>(
    () => game.linuxLaunch ?? {}
  );
  // Patches merge into the latest value even when saves overlap.
  const latest = useRef(settings);

  const handleChange = useCallback(
    async (patch: Partial<LinuxLaunchSettings>) => {
      const next = { ...latest.current, ...patch };
      latest.current = next;
      setSettings(next);
      try {
        await window.electron.updateGameLinuxLaunchSettings(
          game.shop,
          game.objectId,
          next
        );
        onSaved();
      } catch {
        showErrorToast(
          t("linux_launch_save_failed", {
            defaultValue: "Could not save the launch settings",
          })
        );
      }
    },
    [game.shop, game.objectId, onSaved, showErrorToast, t]
  );

  return (
    <div className="game-options-modal__section linux-launch-section">
      <div className="game-options-modal__header">
        <h2>
          {t("linux_launch_title", {
            defaultValue: "Proton launch options",
          })}
        </h2>
        <h4 className="game-options-modal__header-description">
          {t("linux_launch_description", {
            defaultValue:
              "Applied when Hydra launches this game through Proton. Games started by Steam use Steam's own settings.",
          })}
        </h4>
      </div>

      <ProtonOptionsCard
        settings={settings}
        onChange={handleChange}
        protonFamily={detectLinuxProtonFamily(protonName)}
      />
      <GamescopeCard settings={settings} onChange={handleChange} />
      <EnvVariablesCard settings={settings} onChange={handleChange} />
      <WrappersCard settings={settings} onChange={handleChange} />
      <AdvancedCard settings={settings} onChange={handleChange} />
    </div>
  );
}
