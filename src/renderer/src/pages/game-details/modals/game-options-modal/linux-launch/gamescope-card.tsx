import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { CheckboxField, SelectField, TextField } from "@renderer/components";
import { MAX_GAMESCOPE_DIMENSION, MAX_GAMESCOPE_FPS } from "@shared";
import type {
  LinuxGamescopeOptions,
  LinuxGamescopeUpscaler,
  LinuxGamescopeWindowMode,
} from "@types";

import type { LinuxLaunchCardProps } from "./linux-launch-section";

type NumberKey =
  | "gameWidth"
  | "gameHeight"
  | "outputWidth"
  | "outputHeight"
  | "fpsLimit"
  | "fpsLimitUnfocused";

const NUMBER_LIMITS: Record<NumberKey, number> = {
  gameWidth: MAX_GAMESCOPE_DIMENSION,
  gameHeight: MAX_GAMESCOPE_DIMENSION,
  outputWidth: MAX_GAMESCOPE_DIMENSION,
  outputHeight: MAX_GAMESCOPE_DIMENSION,
  fpsLimit: MAX_GAMESCOPE_FPS,
  fpsLimitUnfocused: MAX_GAMESCOPE_FPS,
};

/** A number field that saves on blur; empty means "not set". */
function NumberField({
  value,
  max,
  placeholder,
  disabled,
  onCommit,
}: Readonly<{
  value: number | undefined;
  max: number;
  placeholder: string;
  disabled: boolean;
  onCommit: (value: number | undefined) => void;
}>) {
  const [text, setText] = useState(value?.toString() ?? "");
  useEffect(() => setText(value?.toString() ?? ""), [value]);

  const commit = () => {
    const parsed = Number.parseInt(text, 10);
    const next =
      Number.isInteger(parsed) && parsed > 0 && parsed <= max
        ? parsed
        : undefined;
    setText(next?.toString() ?? "");
    if (next !== value) onCommit(next);
  };

  return (
    <TextField
      theme="dark"
      type="number"
      min={1}
      max={max}
      value={text}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
    />
  );
}

/** Heroic's Gamescope tab, as one card. */
export function GamescopeCard({
  settings,
  onChange,
}: Readonly<LinuxLaunchCardProps>) {
  const { t } = useTranslation("game_details");
  const [available, setAvailable] = useState<boolean | null>(null);
  const options = settings.gamescope ?? {};
  const enabled = options.enabled === true;

  useEffect(() => {
    window.electron
      .isGamescopeAvailable()
      .then(setAvailable)
      .catch(() => setAvailable(false));
  }, []);

  const set = (patch: Partial<LinuxGamescopeOptions>) =>
    void onChange({ gamescope: { ...options, ...patch } });

  const number = (key: NumberKey, placeholder: string) => (
    <NumberField
      value={options[key]}
      max={NUMBER_LIMITS[key]}
      placeholder={placeholder}
      disabled={!enabled}
      onCommit={(value) => set({ [key]: value })}
    />
  );

  const width = t("linux_launch_width", { defaultValue: "Width" });
  const height = t("linux_launch_height", { defaultValue: "Height" });

  return (
    <div className="linux-launch-section__card">
      <CheckboxField
        label={t("linux_launch_gamescope_enable", {
          defaultValue: "Run in Gamescope",
        })}
        checked={enabled}
        disabled={available === false && !enabled}
        onChange={(event) => set({ enabled: event.target.checked })}
      />
      {available === false && (
        <p className="linux-launch-section__hint">
          {t("linux_launch_gamescope_missing", {
            defaultValue:
              "Gamescope is not installed. Install it from your distribution's packages to use these options.",
          })}
        </p>
      )}

      {enabled && (
        <>
          <span className="linux-launch-section__label">
            {t("linux_launch_gamescope_game_resolution", {
              defaultValue: "Game resolution",
            })}
          </span>
          <div className="linux-launch-section__selects">
            {number("gameWidth", width)}
            {number("gameHeight", height)}
          </div>

          <span className="linux-launch-section__label">
            {t("linux_launch_gamescope_output_resolution", {
              defaultValue: "Window resolution",
            })}
          </span>
          <div className="linux-launch-section__selects">
            {number("outputWidth", width)}
            {number("outputHeight", height)}
          </div>

          <div className="linux-launch-section__selects">
            <SelectField
              theme="dark"
              label={t("linux_launch_gamescope_upscaler", {
                defaultValue: "Upscaling",
              })}
              value={options.upscaler ?? "none"}
              options={[
                {
                  key: "none",
                  value: "none",
                  label: t("linux_launch_gamescope_upscaler_none", {
                    defaultValue: "None",
                  }),
                },
                { key: "fsr", value: "fsr", label: "AMD FSR" },
                { key: "nis", value: "nis", label: "NVIDIA NIS" },
                {
                  key: "integer",
                  value: "integer",
                  label: t("linux_launch_gamescope_upscaler_integer", {
                    defaultValue: "Integer",
                  }),
                },
                {
                  key: "stretch",
                  value: "stretch",
                  label: t("linux_launch_gamescope_upscaler_stretch", {
                    defaultValue: "Stretch",
                  }),
                },
              ]}
              onChange={(event) =>
                set({ upscaler: event.target.value as LinuxGamescopeUpscaler })
              }
            />
            <SelectField
              theme="dark"
              label={t("linux_launch_gamescope_window_mode", {
                defaultValue: "Window mode",
              })}
              value={options.windowMode ?? "windowed"}
              options={[
                {
                  key: "windowed",
                  value: "windowed",
                  label: t("linux_launch_gamescope_windowed", {
                    defaultValue: "Windowed",
                  }),
                },
                {
                  key: "fullscreen",
                  value: "fullscreen",
                  label: t("linux_launch_gamescope_fullscreen", {
                    defaultValue: "Fullscreen",
                  }),
                },
                {
                  key: "borderless",
                  value: "borderless",
                  label: t("linux_launch_gamescope_borderless", {
                    defaultValue: "Borderless",
                  }),
                },
              ]}
              onChange={(event) =>
                set({
                  windowMode: event.target.value as LinuxGamescopeWindowMode,
                })
              }
            />
          </div>

          <span className="linux-launch-section__label">
            {t("linux_launch_gamescope_fps_limit", {
              defaultValue: "FPS limit (focused / unfocused)",
            })}
          </span>
          <div className="linux-launch-section__selects">
            {number(
              "fpsLimit",
              t("linux_launch_gamescope_fps_focused", {
                defaultValue: "Focused",
              })
            )}
            {number(
              "fpsLimitUnfocused",
              t("linux_launch_gamescope_fps_unfocused", {
                defaultValue: "Unfocused",
              })
            )}
          </div>

          <CheckboxField
            label={t("linux_launch_gamescope_hdr", { defaultValue: "HDR" })}
            checked={options.hdr === true}
            onChange={(event) => set({ hdr: event.target.checked })}
          />
          <CheckboxField
            label={t("linux_launch_gamescope_vrr", {
              defaultValue: "Adaptive sync (VRR)",
            })}
            checked={options.adaptiveSync === true}
            onChange={(event) => set({ adaptiveSync: event.target.checked })}
          />
          <CheckboxField
            label={t("linux_launch_gamescope_grab_cursor", {
              defaultValue: "Force grab cursor",
            })}
            checked={options.forceGrabCursor === true}
            onChange={(event) => set({ forceGrabCursor: event.target.checked })}
          />

          <ExtraArgsField
            value={options.extraArgs ?? ""}
            onCommit={(extraArgs) => set({ extraArgs })}
          />
        </>
      )}
    </div>
  );
}

function ExtraArgsField({
  value,
  onCommit,
}: Readonly<{ value: string; onCommit: (value: string) => void }>) {
  const { t } = useTranslation("game_details");
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  return (
    <TextField
      theme="dark"
      label={t("linux_launch_gamescope_extra_args", {
        defaultValue: "Additional options",
      })}
      placeholder="--mangoapp"
      value={text}
      spellCheck={false}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        if (text !== value) onCommit(text);
      }}
    />
  );
}
