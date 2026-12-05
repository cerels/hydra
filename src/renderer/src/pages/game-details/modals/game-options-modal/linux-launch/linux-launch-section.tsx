import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@renderer/components";
import { useAppSelector, useToast } from "@renderer/hooks";
import { detectLinuxProtonFamily, type LinuxProtonFamily } from "@shared";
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

/** Every launch tuning card; shared by game options and the app defaults. */
export function LinuxLaunchCards({
  settings,
  onChange,
  protonFamily,
}: Readonly<LinuxLaunchCardProps & { protonFamily?: LinuxProtonFamily }>) {
  return (
    <>
      <ProtonOptionsCard
        settings={settings}
        onChange={onChange}
        protonFamily={protonFamily}
      />
      <GamescopeCard settings={settings} onChange={onChange} />
      <EnvVariablesCard settings={settings} onChange={onChange} />
      <WrappersCard settings={settings} onChange={onChange} />
      <AdvancedCard settings={settings} onChange={onChange} />
    </>
  );
}

/**
 * Keeps the latest settings in a ref so patches from different cards merge
 * even when their saves overlap.
 */
export function useLinuxLaunchSettings(
  initial: LinuxLaunchSettings,
  save: (settings: LinuxLaunchSettings) => Promise<void>
) {
  const { t } = useTranslation("game_details");
  const { showErrorToast } = useToast();
  const [settings, setSettings] = useState(initial);
  const latest = useRef(settings);

  const onChange = useCallback(
    async (patch: Partial<LinuxLaunchSettings>) => {
      const next = { ...latest.current, ...patch };
      latest.current = next;
      setSettings(next);
      try {
        await save(next);
      } catch {
        showErrorToast(
          t("linux_launch_save_failed", {
            defaultValue: "Could not save the launch settings",
          })
        );
      }
    },
    [save, showErrorToast, t]
  );

  return { settings, onChange };
}

interface LinuxLaunchSectionProps {
  game: LibraryGame;
  /** Name of the Proton build the game will launch with. */
  protonName?: string | null;
  onSaved: () => void;
}

function GameLinuxLaunchCards({
  game,
  initial,
  protonName,
  onSaved,
}: Readonly<LinuxLaunchSectionProps & { initial: LinuxLaunchSettings }>) {
  const save = useCallback(
    async (next: LinuxLaunchSettings) => {
      await window.electron.updateGameLinuxLaunchSettings(
        game.shop,
        game.objectId,
        next
      );
      onSaved();
    },
    [game.shop, game.objectId, onSaved]
  );
  const { settings, onChange } = useLinuxLaunchSettings(initial, save);

  return (
    <LinuxLaunchCards
      settings={settings}
      onChange={onChange}
      protonFamily={detectLinuxProtonFamily(protonName)}
    />
  );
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
  const defaults = useAppSelector(
    (state) => state.userPreferences.value?.linuxLaunchDefaults ?? null
  );
  // Tracked locally: the game prop refreshes only after the save round-trip.
  const [usesDefaults, setUsesDefaults] = useState(!game.linuxLaunch);
  // Remounts the cards after a reset so their local rows start over.
  const [generation, setGeneration] = useState(0);

  const resetToDefaults = async () => {
    try {
      await window.electron.updateGameLinuxLaunchSettings(
        game.shop,
        game.objectId,
        null
      );
      setUsesDefaults(true);
      setGeneration((value) => value + 1);
      onSaved();
    } catch {
      showErrorToast(
        t("linux_launch_save_failed", {
          defaultValue: "Could not save the launch settings",
        })
      );
    }
  };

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

      <div className="linux-launch-section__defaults">
        <span className="linux-launch-section__hint">
          {usesDefaults
            ? t("linux_launch_using_defaults", {
                defaultValue:
                  "Using the defaults from Settings > Compatibility. Changing anything here gives this game its own settings.",
              })
            : t("linux_launch_using_own", {
                defaultValue: "This game has its own settings.",
              })}
        </span>
        {!usesDefaults && (
          <Button type="button" theme="outline" onClick={resetToDefaults}>
            {t("linux_launch_reset_defaults", {
              defaultValue: "Use the defaults",
            })}
          </Button>
        )}
      </div>

      <GameLinuxLaunchCards
        key={generation}
        game={game}
        initial={(usesDefaults ? null : game.linuxLaunch) ?? defaults ?? {}}
        protonName={protonName}
        onSaved={() => {
          setUsesDefaults(false);
          onSaved();
        }}
      />
    </div>
  );
}
