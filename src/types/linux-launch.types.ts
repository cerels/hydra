/** One environment variable passed to a game launched through Proton. */
export interface LinuxLaunchEnvVariable {
  key: string;
  value: string;
}

/** A command that wraps the game launch, like `obs-gamecapture` or `strace -f`. */
export interface LinuxLaunchWrapper {
  command: string;
  /** Arguments as typed by the user, split like a shell would. */
  args: string;
}

/**
 * Per-game launch tuning for games Hydra runs through Proton on Linux.
 * Never read or written on other platforms.
 */
export interface LinuxLaunchSettings {
  envVariables?: LinuxLaunchEnvVariable[];
  wrappers?: LinuxLaunchWrapper[];
}
