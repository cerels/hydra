/** Shared by main and renderer so both validate Linux launch settings alike. */

export const LINUX_ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Managed by Hydra's own prefix and Proton settings; overriding them breaks cloud saves. */
export const RESERVED_LINUX_ENV_KEYS: ReadonlySet<string> = new Set([
  "WINEPREFIX",
  "PROTONPATH",
  "STEAM_COMPAT_DATA_PATH",
]);

export const MAX_LINUX_ENV_VARIABLES = 64;
export const MAX_LINUX_WRAPPERS = 16;
export const MAX_LINUX_LAUNCH_VALUE_LENGTH = 4096;
/** Upper bounds for gamescope resolution and FPS fields. */
export const MAX_GAMESCOPE_DIMENSION = 16384;
export const MAX_GAMESCOPE_FPS = 1000;

export const isValidLinuxEnvName = (name: string) =>
  LINUX_ENV_NAME_PATTERN.test(name);

/** Proton builds that honour the extra PROTON_* switches (upscaler upgrades, OptiScaler). */
export type LinuxProtonFamily = "ge-proton" | "proton-cachyos" | "other";

export const detectLinuxProtonFamily = (
  protonName: string | null | undefined
): LinuxProtonFamily => {
  if (!protonName) return "other";
  if (/cachyos/i.test(protonName)) return "proton-cachyos";
  if (/GE-Proton/i.test(protonName)) return "ge-proton";
  return "other";
};

export const isProtonForkFamily = (family: LinuxProtonFamily) =>
  family !== "other";

const UMU_GAME_ID_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;
const STEAM_APP_ID_PATTERN = /^\d+$/;

/**
 * Normalises a umu GAMEID override: a bare Steam app id becomes "umu-<id>".
 * Returns null for anything umu wouldn't accept.
 */
export const normalizeUmuGameId = (
  value: string | null | undefined
): string | null => {
  const id = value?.trim();
  if (!id || !UMU_GAME_ID_PATTERN.test(id)) return null;
  return STEAM_APP_ID_PATTERN.test(id) ? `umu-${id}` : id;
};
