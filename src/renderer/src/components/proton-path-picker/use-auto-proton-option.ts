import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ProtonVersion } from "@types";

export interface AutoProtonOption {
  label: string;
  description: string;
}

export const getPathBasename = (protonPath: string) =>
  protonPath.split("/").findLast((segment) => segment.length > 0) ?? protonPath;

const getVersionName = (versions: ProtonVersion[], protonPath: string) =>
  versions.find((version) => version.path === protonPath)?.name ??
  getPathBasename(protonPath);

/**
 * Describes what "Auto" resolves to at launch, mirroring
 * resolveProtonPathForLaunch: the global default when one is set, else the
 * newest installed CachyOS/GE/UMU build, else whatever umu downloads.
 *
 * Pass `globalDefaultPath` only where Auto falls back to the Settings default
 * (per-game options), not on the Settings default picker itself.
 */
export function useAutoProtonOption(
  versions: ProtonVersion[],
  globalDefaultPath?: string | null
): AutoProtonOption {
  const { t } = useTranslation("game_details");
  const [preferredPath, setPreferredPath] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    window.electron
      .getPreferredProtonPath()
      .then((protonPath) => {
        if (!cancelled) setPreferredPath(protonPath);
      })
      .catch(() => {
        if (!cancelled) setPreferredPath(null);
      });

    return () => {
      cancelled = true;
    };
  }, [versions]);

  const isGlobalDefaultInstalled =
    !!globalDefaultPath &&
    versions.some((version) => version.path === globalDefaultPath);

  if (globalDefaultPath && isGlobalDefaultInstalled) {
    return {
      label: t("proton_version_auto_resolved", {
        version: getVersionName(versions, globalDefaultPath),
      }),
      description: t("proton_source_global_default"),
    };
  }

  if (preferredPath) {
    return {
      label: t("proton_version_auto_resolved", {
        version: getVersionName(versions, preferredPath),
      }),
      description: t("proton_source_preferred_installed"),
    };
  }

  return {
    label: t("proton_version_auto_resolved", {
      version: t("proton_version_umu_latest"),
    }),
    description: t("proton_source_umu_default"),
  };
}
