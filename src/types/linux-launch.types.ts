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

export type LinuxTriState = "auto" | "force" | "off";

/** Proton feature switches, mapped to PROTON_* / DXVK_* variables at launch. */
export interface LinuxProtonOptions {
  /** Native Wayland driver (PROTON_ENABLE_WAYLAND). */
  wayland?: boolean;
  hdr?: LinuxTriState;
  nvapi?: LinuxTriState;
  /** Troubleshooting: fall back from NTSync to Fsync/Esync. */
  disableNtsync?: boolean;
  disableFsync?: boolean;
  /** New WoW64 mode (PROTON_USE_WOW64). */
  wow64?: boolean;
  /** DXVK FPS counter (DXVK_HUD=fps). */
  showFps?: boolean;
  /** GE-Proton / Proton-CachyOS only. */
  dlssUpgrade?: boolean;
  /** GE-Proton / Proton-CachyOS only. */
  fsr4Upgrade?: boolean;
  /** GE-Proton / Proton-CachyOS only. */
  optiScaler?: boolean;
}

export type LinuxGamescopeUpscaler =
  | "none"
  | "fsr"
  | "nis"
  | "integer"
  | "stretch";

export type LinuxGamescopeWindowMode = "windowed" | "fullscreen" | "borderless";

/** Runs the game inside a gamescope session, like Heroic's Gamescope tab. */
export interface LinuxGamescopeOptions {
  enabled?: boolean;
  /** Resolution the game renders at (-w/-h). */
  gameWidth?: number;
  gameHeight?: number;
  /** Resolution of the gamescope window (-W/-H). */
  outputWidth?: number;
  outputHeight?: number;
  upscaler?: LinuxGamescopeUpscaler;
  windowMode?: LinuxGamescopeWindowMode;
  fpsLimit?: number;
  fpsLimitUnfocused?: number;
  hdr?: boolean;
  adaptiveSync?: boolean;
  forceGrabCursor?: boolean;
  /** Extra gamescope arguments, split like a shell would. */
  extraArgs?: string;
}

/** Which GPU to render on in hybrid-graphics laptops. */
export type LinuxGpuOffload = "off" | "mesa" | "nvidia";

/** Heroic's NVIDIA Prime, UMU and verbose log options. */
export interface LinuxAdvancedOptions {
  gpuOffload?: LinuxGpuOffload;
  /** umu-protonfixes id, like "umu-1091500"; a bare Steam app id gets the prefix. */
  umuGameId?: string;
  disableProtonFixes?: boolean;
  verboseLogs?: boolean;
}

/**
 * Per-game launch tuning for games Hydra runs through Proton on Linux.
 * Never read or written on other platforms.
 */
export interface LinuxLaunchSettings {
  envVariables?: LinuxLaunchEnvVariable[];
  wrappers?: LinuxLaunchWrapper[];
  proton?: LinuxProtonOptions;
  gamescope?: LinuxGamescopeOptions;
  advanced?: LinuxAdvancedOptions;
}
