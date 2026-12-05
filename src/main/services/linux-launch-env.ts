import stringArgv from "string-argv";
import type {
  LinuxAdvancedOptions,
  LinuxLaunchEnvVariable,
  LinuxLaunchSettings,
  LinuxLaunchWrapper,
  LinuxGamescopeOptions,
  LinuxGamescopeUpscaler,
  LinuxGamescopeWindowMode,
  LinuxGpuOffload,
  LinuxProtonOptions,
  LinuxTriState,
} from "@types";
import {
  MAX_GAMESCOPE_DIMENSION,
  MAX_GAMESCOPE_FPS,
  MAX_LINUX_ENV_VARIABLES,
  MAX_LINUX_LAUNCH_VALUE_LENGTH,
  MAX_LINUX_WRAPPERS,
  RESERVED_LINUX_ENV_KEYS,
  detectLinuxProtonFamily,
  isProtonForkFamily,
  isValidLinuxEnvName,
  normalizeUmuGameId,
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
  /** Resolved gamescope binary, or null when it isn't installed. */
  gamescopePath?: string | null;
}

export interface LinuxLaunchOverrides {
  env: Record<string, string>;
  /** Outermost first; each entry is a command followed by its arguments. */
  wrappers: string[][];
  /** Env keys that were dropped because Hydra manages them. */
  ignoredKeys: string[];
  /** Tools that were enabled but not found, so they were left out. */
  missingTools: string[];
}

const EMPTY_OVERRIDES: LinuxLaunchOverrides = {
  env: {},
  wrappers: [],
  ignoredKeys: [],
  missingTools: [],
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

const GAMESCOPE_UPSCALERS: ReadonlySet<string> = new Set([
  "none",
  "fsr",
  "nis",
  "integer",
  "stretch",
]);
const GAMESCOPE_WINDOW_MODES: ReadonlySet<string> = new Set([
  "windowed",
  "fullscreen",
  "borderless",
]);
const GAMESCOPE_FLAGS = [
  "enabled",
  "hdr",
  "adaptiveSync",
  "forceGrabCursor",
] as const satisfies readonly (keyof LinuxGamescopeOptions)[];

const toBoundedInteger = (value: unknown, max: number): number | undefined =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value > 0 &&
  value <= max
    ? value
    : undefined;

const sanitizeGamescopeOptions = (value: unknown): LinuxGamescopeOptions => {
  if (!isRecord(value)) return {};

  const options: LinuxGamescopeOptions = {};
  for (const flag of GAMESCOPE_FLAGS) {
    if (value[flag] === true) options[flag] = true;
  }
  for (const key of [
    "gameWidth",
    "gameHeight",
    "outputWidth",
    "outputHeight",
  ] as const) {
    const dimension = toBoundedInteger(value[key], MAX_GAMESCOPE_DIMENSION);
    if (dimension !== undefined) options[key] = dimension;
  }
  for (const key of ["fpsLimit", "fpsLimitUnfocused"] as const) {
    const fps = toBoundedInteger(value[key], MAX_GAMESCOPE_FPS);
    if (fps !== undefined) options[key] = fps;
  }
  if (
    typeof value.upscaler === "string" &&
    GAMESCOPE_UPSCALERS.has(value.upscaler)
  ) {
    options.upscaler = value.upscaler as LinuxGamescopeUpscaler;
  }
  if (
    typeof value.windowMode === "string" &&
    GAMESCOPE_WINDOW_MODES.has(value.windowMode)
  ) {
    options.windowMode = value.windowMode as LinuxGamescopeWindowMode;
  }
  const extraArgs = toBoundedString(value.extraArgs)?.trim();
  if (extraArgs) options.extraArgs = extraArgs;
  return options;
};

/** Builds the gamescope argv (ending in "--") the same way Heroic does. */
export const gamescopeArgs = (
  options: LinuxGamescopeOptions,
  binary = "gamescope"
): string[] => {
  const args = [binary];
  const pair = (flag: string, value: number | undefined) => {
    if (value !== undefined) args.push(flag, String(value));
  };

  pair("-w", options.gameWidth);
  pair("-h", options.gameHeight);
  pair("-W", options.outputWidth);
  pair("-H", options.outputHeight);

  switch (options.upscaler) {
    case "fsr":
      args.push("-F", "fsr");
      break;
    case "nis":
      args.push("-F", "nis");
      break;
    case "integer":
      args.push("-S", "integer");
      break;
    case "stretch":
      args.push("-S", "stretch");
      break;
    default:
      break;
  }

  if (options.windowMode === "fullscreen") args.push("-f");
  if (options.windowMode === "borderless") args.push("-b");

  pair("-r", options.fpsLimit);
  pair("-o", options.fpsLimitUnfocused);

  if (options.forceGrabCursor) args.push("--force-grab-cursor");
  if (options.hdr) args.push("--hdr-enabled");
  if (options.adaptiveSync) args.push("--adaptive-sync");
  if (options.extraArgs) args.push(...stringArgv(options.extraArgs));

  args.push("--");
  return args;
};

const GPU_OFFLOAD_MODES: ReadonlySet<string> = new Set(["mesa", "nvidia"]);

const sanitizeAdvancedOptions = (value: unknown): LinuxAdvancedOptions => {
  if (!isRecord(value)) return {};

  const options: LinuxAdvancedOptions = {};
  if (
    typeof value.gpuOffload === "string" &&
    GPU_OFFLOAD_MODES.has(value.gpuOffload)
  ) {
    options.gpuOffload = value.gpuOffload as LinuxGpuOffload;
  }
  const umuGameId =
    typeof value.umuGameId === "string" ? value.umuGameId.trim() : "";
  if (normalizeUmuGameId(umuGameId)) options.umuGameId = umuGameId;
  if (value.disableProtonFixes === true) options.disableProtonFixes = true;
  if (value.verboseLogs === true) options.verboseLogs = true;
  return options;
};

/** Maps GPU offload, UMU and logging options to env vars, like Heroic. */
export const advancedOptionsToEnv = (
  options: LinuxAdvancedOptions | undefined
): Record<string, string> => {
  if (!options) return {};
  const env: Record<string, string> = {};

  if (options.gpuOffload === "mesa") {
    env.DRI_PRIME = "1";
  } else if (options.gpuOffload === "nvidia") {
    env.DRI_PRIME = "1";
    env.__NV_PRIME_RENDER_OFFLOAD = "1";
    env.__GLX_VENDOR_LIBRARY_NAME = "nvidia";
    env.__VK_LAYER_NV_optimus = "NVIDIA_only";
  }

  const gameId = normalizeUmuGameId(options.umuGameId);
  if (gameId) env.GAMEID = gameId;
  if (options.disableProtonFixes) env.PROTONFIXES_DISABLE = "1";

  if (options.verboseLogs) {
    env.WINEDEBUG = "+fixme";
    env.DXVK_LOG_LEVEL = "info";
    env.VKD3D_DEBUG = "fixme";
  }

  return env;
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
    gamescope: sanitizeGamescopeOptions(input.gamescope),
    advanced: sanitizeAdvancedOptions(input.advanced),
  };
};

/**
 * A game's own settings replace the app-wide defaults as a whole, like
 * Heroic: defaults only apply to games that were never customised.
 */
export const resolveEffectiveLinuxLaunchSettings = (
  gameSettings: LinuxLaunchSettings | null | undefined,
  defaults: unknown
): LinuxLaunchSettings | null => {
  if (gameSettings) return gameSettings;
  return defaults ? sanitizeLinuxLaunchSettings(defaults) : null;
};

export const buildLinuxLaunchOverrides = (
  settings: LinuxLaunchSettings | null | undefined,
  context: LinuxLaunchContext = {},
  platform: NodeJS.Platform = process.platform
): LinuxLaunchOverrides => {
  if (platform !== "linux" || !settings) return EMPTY_OVERRIDES;

  // Switches first, so a variable typed in the table wins over a toggle.
  const env: Record<string, string> = {
    ...protonOptionsToEnv(
      settings.proton,
      detectLinuxProtonFamily(protonNameFromPath(context.protonPath))
    ),
    ...advancedOptionsToEnv(settings.advanced),
  };
  const ignoredKeys: string[] = [];

  for (const { key, value } of settings.envVariables ?? []) {
    if (!isValidLinuxEnvName(key)) continue;
    if (RESERVED_LINUX_ENV_KEYS.has(key)) {
      ignoredKeys.push(key);
      continue;
    }
    env[key] = value;
  }

  const userWrappers = (settings.wrappers ?? [])
    .filter(({ command }) => command.trim().length > 0)
    .map(({ command, args }) => [command.trim(), ...stringArgv(args ?? "")]);

  // Gamescope is always the outermost wrapper, as in Heroic.
  const wrappers: string[][] = [];
  const missingTools: string[] = [];
  if (settings.gamescope?.enabled) {
    if (context.gamescopePath) {
      wrappers.push(gamescopeArgs(settings.gamescope, context.gamescopePath));
    } else {
      missingTools.push("gamescope");
    }
  }
  wrappers.push(...userWrappers);

  return { env, wrappers, ignoredKeys, missingTools };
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
