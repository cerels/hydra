import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { CheckboxField, SelectField, TextField } from "@renderer/components";
import { normalizeUmuGameId } from "@shared";
import type { LinuxAdvancedOptions, LinuxGpuOffload } from "@types";

import type { LinuxLaunchCardProps } from "./linux-launch-section";

/** Heroic's NVIDIA Prime, UMU options and verbose logs. */
export function AdvancedCard({
  settings,
  onChange,
}: Readonly<LinuxLaunchCardProps>) {
  const { t } = useTranslation("game_details");
  const options = settings.advanced ?? {};
  const [gameId, setGameId] = useState(options.umuGameId ?? "");
  useEffect(() => setGameId(options.umuGameId ?? ""), [options.umuGameId]);

  const set = (patch: Partial<LinuxAdvancedOptions>) =>
    void onChange({ advanced: { ...options, ...patch } });

  const gameIdInvalid = gameId.trim() !== "" && !normalizeUmuGameId(gameId);

  return (
    <div className="linux-launch-section__card">
      <span className="linux-launch-section__label">
        {t("linux_launch_advanced_title", { defaultValue: "Advanced" })}
      </span>

      <SelectField
        theme="dark"
        label={t("linux_launch_gpu_offload", {
          defaultValue: "GPU on hybrid graphics laptops",
        })}
        value={options.gpuOffload ?? "off"}
        options={[
          {
            key: "off",
            value: "off",
            label: t("linux_launch_gpu_offload_off", {
              defaultValue: "System default",
            }),
          },
          {
            key: "mesa",
            value: "mesa",
            label: t("linux_launch_gpu_offload_mesa", {
              defaultValue: "Dedicated AMD or Intel GPU (DRI_PRIME)",
            }),
          },
          {
            key: "nvidia",
            value: "nvidia",
            label: t("linux_launch_gpu_offload_nvidia", {
              defaultValue: "Dedicated NVIDIA GPU (PRIME render offload)",
            }),
          },
        ]}
        onChange={(event) =>
          set({ gpuOffload: event.target.value as LinuxGpuOffload })
        }
      />

      <TextField
        theme="dark"
        label={t("linux_launch_umu_game_id", {
          defaultValue: "UMU game ID",
        })}
        hint={t("linux_launch_umu_game_id_hint", {
          defaultValue:
            "Picks which game fixes umu applies. A Steam app id like 1091500 works too. Leave empty to use the game's own id.",
        })}
        error={
          gameIdInvalid
            ? t("linux_launch_umu_game_id_invalid", {
                defaultValue: "Use letters, digits, '.', '_' or '-'",
              })
            : undefined
        }
        placeholder="umu-1091500"
        value={gameId}
        spellCheck={false}
        onChange={(event) => setGameId(event.target.value)}
        onBlur={() => {
          if (gameIdInvalid) return;
          const next = gameId.trim() || undefined;
          if (next !== options.umuGameId) set({ umuGameId: next });
        }}
      />

      <CheckboxField
        label={t("linux_launch_disable_protonfixes", {
          defaultValue: "Disable umu game fixes",
        })}
        checked={options.disableProtonFixes === true}
        onChange={(event) => set({ disableProtonFixes: event.target.checked })}
      />
      <CheckboxField
        label={t("linux_launch_verbose_logs", {
          defaultValue: "Verbose Wine, DXVK and VKD3D logs",
        })}
        checked={options.verboseLogs === true}
        onChange={(event) => set({ verboseLogs: event.target.checked })}
      />
    </div>
  );
}
