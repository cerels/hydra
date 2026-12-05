import stringArgv from "string-argv";
import type {
  LinuxLaunchEnvVariable,
  LinuxLaunchSettings,
  LinuxLaunchWrapper,
  LinuxProtonOptions,
  LinuxTriState,
} from "@types";
import {
  MAX_LINUX_ENV_VARIABLES,
  MAX_LINUX_LAUNCH_VALUE_LENGTH,
  MAX_LINUX_WRAPPERS,
  RESERVED_LINUX_ENV_KEYS,
  detectLinuxProtonFamily,
  isProtonForkFamily,
  isValidLinuxEnvName,
  type LinuxProtonFamily,
} from "../../shared/linux-launch";

/**
 * Turns a game's Linux launch settings into the environment and wrapper
 * commands used when Hydra starts it through umu/Proton. Pure, so every
 * option is unit tested, and a no-op on any platform other than Linux.
 */

export interface LinuxLaunchContext {
  /** Proton build the game will run with, when known. */
  protonPath?: string | null;
}

export interface LinuxLaunchOverrides {
  env: Record<string, string>;
  /** Outermost first; each entry is a command followed by its arguments. */
  wrappers: string[][];
  /** Env keys that were dropped because Hydra manages them. */
  ignoredKeys: string[];
}

const EMPTY_OVERRIDES: LinuxLaunchOverrides = {
  env: {},
  wrappers: [],
  ignoredKeys: [],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const toBoundedString = (value: unknown): string | null =>
  typeof value === "string" && value.length <= MAX_LINUX_LAUNCH_VALUE_LENGTH
    ? value
    : null;

const sanitizeEnvVariables = (value: unknown): LinuxLaunchEnvVariable[] => {
  if (!Array.isArray(value)) return [];

  const variables: LinuxLaunchEnvVariable[] = [];
  for (const entry of value.slice(0, MAX_LINUX_ENV_VARIABLES)) {
    if (!isRecord(entry)) continue;
    const key = toBoundedString(entry.key)?.trim();
    const envValue = toBoundedString(entry.value);
    if (!key || envValue === null) continue;
    variables.push({ key, value: envValue });
  }
  return variables;
};

const sanitizeWrappers = (value: unknown): LinuxLaunchWrapper[] => {
  if (!Array.isArray(value)) return [];

  const wrappers: LinuxLaunchWrapper[] = [];
  for (const entry of value.slice(0, MAX_LINUX_WRAPPERS)) {
    if (!isRecord(entry)) continue;
    const command = toBoundedString(entry.command)?.trim();
    const args = toBoundedString(entry.args ?? "") ?? "";
    if (!command) continue;
    wrappers.push({ command, args: args.trim() });
  }
  return wrappers;
};

const TRI_STATES: ReadonlySet<string> = new Set(["auto", "force", "off"]);

const PROTON_FLAGS = [
  "wayland",
  "disableNtsync",
  "disableFsync",
  "wow64",
  "showFps",
  "dlssUpgrade",
  "fsr4Upgrade",
  "optiScaler",
] as const satisfies readonly (keyof LinuxProtonOptions)[];

const sanitizeProtonOptions = (value: unknown): LinuxProtonOptions => {
  if (!isRecord(value)) return {};

  const options: LinuxProtonOptions = {};
  for (const flag of PROTON_FLAGS) {
    if (value[flag] === true) options[flag] = true;
  }
  for (const key of ["hdr", "nvapi"] as const) {
    const state = value[key];
    if (
      typeof state === "string" &&
      TRI_STATES.has(state) &&
      state !== "auto"
    ) {
      options[key] = state as LinuxTriState;
    }
  }
  return options;
};

/** Maps Proton switches to env vars the same way Heroic's launcher does. */
export const protonOptionsToEnv = (
  options: LinuxProtonOptions | undefined,
  family: LinuxProtonFamily
): Record<string, string> => {
  if (!options) return {};
  const env: Record<string, string> = {};

  if (options.wayland) env.PROTON_ENABLE_WAYLAND = "1";
  if (options.wow64) env.PROTON_USE_WOW64 = "1";
  if (options.disableFsync) env.PROTON_NO_FSYNC = "1";
  if (options.showFps) env.DXVK_HUD = "fps";

  if (options.disableNtsync) {
    if (family === "proton-cachyos") env.PROTON_USE_NTSYNC = "0";
    else env.PROTON_NO_NTSYNC = "1";
  }

  if (options.hdr === "off") {
    env.DXVK_HDR = "0";
  } else if (options.hdr === "force") {
    env.PROTON_ENABLE_HDR = "1";
    env.DXVK_HDR = "1";
  }

  if (options.nvapi === "off") {
    env.PROTON_DISABLE_NVAPI = "1";
  } else if (options.nvapi === "force") {
    env.PROTON_FORCE_NVAPI = "1";
    // Older Proton builds only know the enable switch.
    env.PROTON_ENABLE_NVAPI = "1";
  }

  if (isProtonForkFamily(family)) {
    if (options.dlssUpgrade) {
      env.PROTON_DLSS_UPGRADE = "1";
      env.PROTON_STREAMLINE_UPGRADE = "1";
    }
    if (options.fsr4Upgrade) env.PROTON_FSR4_UPGRADE = "1";
    if (options.optiScaler) env.PROTON_USE_OPTISCALER = "1";
  }

  return env;
};

const protonNameFromPath = (protonPath: string | null | undefined) =>
  protonPath?.replace(/\/+$/, "").split("/").pop() ?? null;

/**
 * Validates settings coming from the renderer. Rows the user is still typing
 * (empty key or command) are dropped; invalid names are kept so the user can
 * fix them, and are skipped at launch instead.
 */
export const sanitizeLinuxLaunchSettings = (
  input: unknown
): LinuxLaunchSettings => {
  if (!isRecord(input)) return {};

  return {
    envVariables: sanitizeEnvVariables(input.envVariables),
    wrappers: sanitizeWrappers(input.wrappers),
    proton: sanitizeProtonOptions(input.proton),
  };
};

export const buildLinuxLaunchOverrides = (
  settings: LinuxLaunchSettings | null | undefined,
  context: LinuxLaunchContext = {},
  platform: NodeJS.Platform = process.platform
): LinuxLaunchOverrides => {
  if (platform !== "linux" || !settings) return EMPTY_OVERRIDES;

  // Switches first, so a variable typed in the table wins over a toggle.
  const env: Record<string, string> = protonOptionsToEnv(
    settings.proton,
    detectLinuxProtonFamily(protonNameFromPath(context.protonPath))
  );
  const ignoredKeys: string[] = [];

  for (const { key, value } of settings.envVariables ?? []) {
    if (!isValidLinuxEnvName(key)) continue;
    if (RESERVED_LINUX_ENV_KEYS.has(key)) {
      ignoredKeys.push(key);
      continue;
    }
    env[key] = value;
  }

  const wrappers = (settings.wrappers ?? [])
    .filter(({ command }) => command.trim().length > 0)
    .map(({ command, args }) => [command.trim(), ...stringArgv(args ?? "")]);

  return { env, wrappers, ignoredKeys };
};

/** Prefixes a command with wrapper commands, outermost first. */
export const applyLinuxWrappers = (
  command: string,
  args: string[],
  wrappers: string[][]
): { command: string; args: string[] } => {
  const argv = [...wrappers.flat(), command, ...args];
  return { command: argv[0], args: argv.slice(1) };
};
