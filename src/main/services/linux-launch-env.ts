import stringArgv from "string-argv";
import type {
  LinuxLaunchEnvVariable,
  LinuxLaunchSettings,
  LinuxLaunchWrapper,
} from "@types";
import {
  MAX_LINUX_ENV_VARIABLES,
  MAX_LINUX_LAUNCH_VALUE_LENGTH,
  MAX_LINUX_WRAPPERS,
  RESERVED_LINUX_ENV_KEYS,
  isValidLinuxEnvName,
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
  };
};

export const buildLinuxLaunchOverrides = (
  settings: LinuxLaunchSettings | null | undefined,
  _context: LinuxLaunchContext = {},
  platform: NodeJS.Platform = process.platform
): LinuxLaunchOverrides => {
  if (platform !== "linux" || !settings) return EMPTY_OVERRIDES;

  const env: Record<string, string> = {};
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
