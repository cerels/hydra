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

export const isValidLinuxEnvName = (name: string) =>
  LINUX_ENV_NAME_PATTERN.test(name);
