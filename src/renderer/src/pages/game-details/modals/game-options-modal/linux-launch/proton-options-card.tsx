import { useTranslation } from "react-i18next";

import { CheckboxField, SelectField } from "@renderer/components";
import { isProtonForkFamily, type LinuxProtonFamily } from "@shared";
import type { LinuxProtonOptions, LinuxTriState } from "@types";

import type { LinuxLaunchCardProps } from "./linux-launch-section";

type ProtonFlag = {
  [K in keyof LinuxProtonOptions]-?: LinuxProtonOptions[K] extends
    | boolean
    | undefined
    ? K
    : never;
}[keyof LinuxProtonOptions];

interface ProtonOptionsCardProps extends LinuxLaunchCardProps {
  /** Unknown for app-wide defaults: then the fork-only rows stay enabled. */
  protonFamily?: LinuxProtonFamily;
}

/** Heroic's "Graphics & translation" and "Performance" Proton switches. */
export function ProtonOptionsCard({
  settings,
  onChange,
  protonFamily,
}: Readonly<ProtonOptionsCardProps>) {
  const { t } = useTranslation("game_details");
  const options = settings.proton ?? {};
  const forkOnly =
    protonFamily !== undefined && !isProtonForkFamily(protonFamily);

  const set = (patch: Partial<LinuxProtonOptions>) =>
    void onChange({ proton: { ...options, ...patch } });

  const triStateOptions = [
    {
      key: "auto",
      value: "auto",
      label: t("linux_launch_auto", { defaultValue: "Auto (recommended)" }),
    },
    {
      key: "force",
      value: "force",
      label: t("linux_launch_force", { defaultValue: "Force on" }),
    },
    {
      key: "off",
      value: "off",
      label: t("linux_launch_off", { defaultValue: "Off" }),
    },
  ];

  const flag = (key: ProtonFlag, label: string, disabled = false) => (
    <CheckboxField
      label={label}
      checked={options[key] === true}
      disabled={disabled}
      onChange={(event) => set({ [key]: event.target.checked })}
    />
  );

  const triState = (key: "hdr" | "nvapi", label: string) => (
    <SelectField
      theme="dark"
      label={label}
      value={options[key] ?? "auto"}
      options={triStateOptions}
      onChange={(event) => set({ [key]: event.target.value as LinuxTriState })}
    />
  );

  return (
    <div className="linux-launch-section__card">
      <span className="linux-launch-section__label">
        {t("linux_launch_proton_title", { defaultValue: "Proton options" })}
      </span>

      <div className="linux-launch-section__selects">
        {triState("hdr", t("linux_launch_hdr", { defaultValue: "HDR" }))}
        {triState(
          "nvapi",
          t("linux_launch_nvapi", { defaultValue: "NVAPI / DLSS" })
        )}
      </div>

      {flag(
        "wayland",
        t("linux_launch_wayland", {
          defaultValue: "Use the Wayland driver (experimental)",
        })
      )}
      {flag(
        "showFps",
        t("linux_launch_show_fps", {
          defaultValue: "Show FPS (DXVK, DirectX 9 to 11)",
        })
      )}
      {flag(
        "wow64",
        t("linux_launch_wow64", { defaultValue: "Use the new WoW64 mode" })
      )}
      {flag(
        "disableNtsync",
        t("linux_launch_disable_ntsync", {
          defaultValue: "Disable NTSync (troubleshooting)",
        })
      )}
      {flag(
        "disableFsync",
        t("linux_launch_disable_fsync", {
          defaultValue: "Disable Fsync (troubleshooting)",
        })
      )}

      <span className="linux-launch-section__label">
        {t("linux_launch_upscaling_title", { defaultValue: "Upscaling" })}
      </span>
      {forkOnly && (
        <p className="linux-launch-section__hint">
          {t("linux_launch_fork_only", {
            defaultValue:
              "Needs GE-Proton or Proton-CachyOS. Pick one in Proton version above.",
          })}
        </p>
      )}
      {protonFamily === undefined && (
        <p className="linux-launch-section__hint">
          {t("linux_launch_fork_only_defaults", {
            defaultValue:
              "Only applied to games running on GE-Proton or Proton-CachyOS.",
          })}
        </p>
      )}
      {flag(
        "dlssUpgrade",
        t("linux_launch_dlss_upgrade", {
          defaultValue: "Upgrade DLSS to the latest version",
        }),
        forkOnly
      )}
      {flag(
        "fsr4Upgrade",
        t("linux_launch_fsr4_upgrade", {
          defaultValue: "Upgrade FSR 3.1 to FSR 4",
        }),
        forkOnly
      )}
      {flag(
        "optiScaler",
        t("linux_launch_optiscaler", { defaultValue: "Enable OptiScaler" }),
        forkOnly
      )}
    </div>
  );
}
