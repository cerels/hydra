import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import { runInThisContext } from "node:vm";
import stringArgv from "string-argv";
import ts from "typescript";
import * as sharedLinuxLaunch from "../../shared/linux-launch.ts";
import type * as LinuxLaunchEnv from "./linux-launch-env";

const { MAX_LINUX_ENV_VARIABLES } = sharedLinuxLaunch;

// The module imports shared code by an extensionless path that the test
// loader can't resolve, so load it as CommonJS with its imports supplied.
const loadModule = (): typeof LinuxLaunchEnv => {
  const source = ts.transpileModule(
    fs.readFileSync(new URL("./linux-launch-env.ts", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } }
  ).outputText;
  const dependencies: Record<string, unknown> = {
    "string-argv": { __esModule: true, default: stringArgv },
    "../../shared/linux-launch": sharedLinuxLaunch,
  };
  const module = { exports: {} as typeof LinuxLaunchEnv };
  const evaluate = runInThisContext(
    `(function (module, exports, require) {${source}\n})`
  ) as (
    module: { exports: unknown },
    exports: unknown,
    require: (name: string) => unknown
  ) => void;
  evaluate(module, module.exports, (name: string) => {
    if (!(name in dependencies)) throw new Error(`Unexpected import ${name}`);
    return dependencies[name];
  });
  return module.exports;
};

const {
  advancedOptionsToEnv,
  applyLinuxWrappers,
  buildLinuxLaunchOverrides,
  gamescopeArgs,
  protonOptionsToEnv,
  resolveEffectiveLinuxLaunchSettings,
  sanitizeLinuxLaunchSettings,
} = loadModule();

describe("buildLinuxLaunchOverrides", () => {
  it("does nothing outside Linux", () => {
    const overrides = buildLinuxLaunchOverrides(
      {
        envVariables: [{ key: "DXVK_HUD", value: "fps" }],
        wrappers: [{ command: "strace", args: "-f" }],
      },
      {},
      "win32"
    );
    assert.deepEqual(overrides, {
      env: {},
      wrappers: [],
      ignoredKeys: [],
      missingTools: [],
    });
  });

  it("does nothing without settings", () => {
    assert.deepEqual(buildLinuxLaunchOverrides(null, {}, "linux").env, {});
  });

  it("passes valid env variables and skips invalid names", () => {
    const { env } = buildLinuxLaunchOverrides(
      {
        envVariables: [
          { key: "DXVK_HUD", value: "fps,frametimes" },
          { key: "1BAD", value: "x" },
          { key: "WITH SPACE", value: "x" },
          { key: "EMPTY", value: "" },
        ],
      },
      {},
      "linux"
    );
    assert.deepEqual(env, { DXVK_HUD: "fps,frametimes", EMPTY: "" });
  });

  it("drops keys Hydra manages and reports them", () => {
    const overrides = buildLinuxLaunchOverrides(
      {
        envVariables: [
          { key: "WINEPREFIX", value: "/tmp/other" },
          { key: "PROTONPATH", value: "/tmp/proton" },
          { key: "MANGOHUD_CONFIG", value: "fps_only" },
        ],
      },
      {},
      "linux"
    );
    assert.deepEqual(overrides.env, { MANGOHUD_CONFIG: "fps_only" });
    assert.deepEqual(overrides.ignoredKeys, ["WINEPREFIX", "PROTONPATH"]);
  });

  it("splits wrapper arguments like a shell", () => {
    const { wrappers } = buildLinuxLaunchOverrides(
      {
        wrappers: [
          { command: "obs-gamecapture", args: "" },
          { command: "taskset", args: `-c "0-3"` },
          { command: "   ", args: "ignored" },
        ],
      },
      {},
      "linux"
    );
    assert.deepEqual(wrappers, [["obs-gamecapture"], ["taskset", "-c", "0-3"]]);
  });
});

describe("applyLinuxWrappers", () => {
  it("keeps the command when there are no wrappers", () => {
    assert.deepEqual(applyLinuxWrappers("umu-run", ["game.exe"], []), {
      command: "umu-run",
      args: ["game.exe"],
    });
  });

  it("puts the first wrapper outermost", () => {
    assert.deepEqual(
      applyLinuxWrappers(
        "umu-run",
        ["game.exe"],
        [["gamescope", "-f", "--"], ["obs-gamecapture"]]
      ),
      {
        command: "gamescope",
        args: ["-f", "--", "obs-gamecapture", "umu-run", "game.exe"],
      }
    );
  });
});

describe("sanitizeLinuxLaunchSettings", () => {
  it("rejects non-objects", () => {
    assert.deepEqual(sanitizeLinuxLaunchSettings("nope"), {});
    assert.deepEqual(sanitizeLinuxLaunchSettings(null), {});
  });

  it("drops half-typed rows and trims names", () => {
    assert.deepEqual(
      sanitizeLinuxLaunchSettings({
        envVariables: [
          { key: " DXVK_HUD ", value: "fps" },
          { key: "", value: "x" },
          { key: "NUM", value: 3 },
        ],
        wrappers: [{ command: " strace ", args: " -f " }, { command: "" }],
      }),
      {
        envVariables: [{ key: "DXVK_HUD", value: "fps" }],
        wrappers: [{ command: "strace", args: "-f" }],
        proton: {},
        gamescope: {},
        advanced: {},
      }
    );
  });

  it("keeps only known Proton switches and non-default modes", () => {
    assert.deepEqual(
      sanitizeLinuxLaunchSettings({
        proton: {
          wayland: true,
          wow64: "yes",
          hdr: "force",
          nvapi: "auto",
          unknown: true,
        },
      }).proton,
      { wayland: true, hdr: "force" }
    );
  });

  it("caps the number of rows", () => {
    const many = Array.from(
      { length: MAX_LINUX_ENV_VARIABLES + 10 },
      (_, i) => ({ key: `K${i}`, value: "1" })
    );
    const result = sanitizeLinuxLaunchSettings({ envVariables: many });
    assert.equal(result.envVariables?.length, MAX_LINUX_ENV_VARIABLES);
  });
});

describe("protonOptionsToEnv", () => {
  it("maps the common switches", () => {
    assert.deepEqual(
      protonOptionsToEnv(
        {
          wayland: true,
          wow64: true,
          disableFsync: true,
          showFps: true,
          hdr: "force",
          nvapi: "off",
        },
        "other"
      ),
      {
        PROTON_ENABLE_WAYLAND: "1",
        PROTON_USE_WOW64: "1",
        PROTON_NO_FSYNC: "1",
        DXVK_HUD: "fps",
        PROTON_ENABLE_HDR: "1",
        DXVK_HDR: "1",
        PROTON_DISABLE_NVAPI: "1",
      }
    );
  });

  it("uses the CachyOS switch to disable NTSync", () => {
    assert.deepEqual(
      protonOptionsToEnv({ disableNtsync: true }, "proton-cachyos"),
      { PROTON_USE_NTSYNC: "0" }
    );
    assert.deepEqual(protonOptionsToEnv({ disableNtsync: true }, "ge-proton"), {
      PROTON_NO_NTSYNC: "1",
    });
  });

  it("only sends upscaler switches to GE-Proton and Proton-CachyOS", () => {
    const options = { dlssUpgrade: true, fsr4Upgrade: true, optiScaler: true };
    assert.deepEqual(protonOptionsToEnv(options, "other"), {});
    assert.deepEqual(protonOptionsToEnv(options, "ge-proton"), {
      PROTON_DLSS_UPGRADE: "1",
      PROTON_STREAMLINE_UPGRADE: "1",
      PROTON_FSR4_UPGRADE: "1",
      PROTON_USE_OPTISCALER: "1",
    });
  });

  it("turns HDR off and forces NVAPI", () => {
    assert.deepEqual(
      protonOptionsToEnv({ hdr: "off", nvapi: "force" }, "other"),
      {
        DXVK_HDR: "0",
        PROTON_FORCE_NVAPI: "1",
        PROTON_ENABLE_NVAPI: "1",
      }
    );
  });
});

describe("buildLinuxLaunchOverrides with Proton switches", () => {
  it("detects the Proton family from the build path", () => {
    const { env } = buildLinuxLaunchOverrides(
      { proton: { fsr4Upgrade: true, disableNtsync: true } },
      {
        protonPath: "/home/me/.steam/compatibilitytools.d/proton-cachyos-10.0/",
      },
      "linux"
    );
    assert.deepEqual(env, {
      PROTON_USE_NTSYNC: "0",
      PROTON_FSR4_UPGRADE: "1",
    });
  });

  it("lets a table variable override a switch", () => {
    const { env } = buildLinuxLaunchOverrides(
      {
        proton: { showFps: true },
        envVariables: [{ key: "DXVK_HUD", value: "full" }],
      },
      {},
      "linux"
    );
    assert.deepEqual(env, { DXVK_HUD: "full" });
  });

  it("ignores switches outside Linux", () => {
    assert.deepEqual(
      buildLinuxLaunchOverrides({ proton: { wayland: true } }, {}, "win32").env,
      {}
    );
  });
});

describe("gamescope", () => {
  const full = {
    enabled: true,
    gameWidth: 1280,
    gameHeight: 720,
    outputWidth: 2560,
    outputHeight: 1440,
    upscaler: "fsr" as const,
    windowMode: "fullscreen" as const,
    fpsLimit: 60,
    fpsLimitUnfocused: 10,
    forceGrabCursor: true,
    hdr: true,
    adaptiveSync: true,
    extraArgs: `--mangoapp --expose-wayland`,
  };

  it("builds the argv in Heroic's order and ends with --", () => {
    assert.deepEqual(gamescopeArgs(full, "/usr/bin/gamescope"), [
      "/usr/bin/gamescope",
      "-w",
      "1280",
      "-h",
      "720",
      "-W",
      "2560",
      "-H",
      "1440",
      "-F",
      "fsr",
      "-f",
      "-r",
      "60",
      "-o",
      "10",
      "--force-grab-cursor",
      "--hdr-enabled",
      "--adaptive-sync",
      "--mangoapp",
      "--expose-wayland",
      "--",
    ]);
  });

  it("uses the scaler flag for integer and stretch, -b for borderless", () => {
    assert.deepEqual(
      gamescopeArgs({ upscaler: "integer", windowMode: "borderless" }),
      ["gamescope", "-S", "integer", "-b", "--"]
    );
    assert.deepEqual(gamescopeArgs({ upscaler: "stretch" }), [
      "gamescope",
      "-S",
      "stretch",
      "--",
    ]);
  });

  it("wraps outside the user's wrappers when installed", () => {
    const { wrappers, missingTools } = buildLinuxLaunchOverrides(
      {
        gamescope: { enabled: true, fpsLimit: 30 },
        wrappers: [{ command: "obs-gamecapture", args: "" }],
      },
      { gamescopePath: "/usr/bin/gamescope" },
      "linux"
    );
    assert.deepEqual(wrappers, [
      ["/usr/bin/gamescope", "-r", "30", "--"],
      ["obs-gamecapture"],
    ]);
    assert.deepEqual(missingTools, []);
  });

  it("launches without it and reports when not installed", () => {
    const { wrappers, missingTools } = buildLinuxLaunchOverrides(
      { gamescope: { enabled: true } },
      { gamescopePath: null },
      "linux"
    );
    assert.deepEqual(wrappers, []);
    assert.deepEqual(missingTools, ["gamescope"]);
  });

  it("is ignored when disabled", () => {
    const { wrappers } = buildLinuxLaunchOverrides(
      { gamescope: { enabled: false, fpsLimit: 30 } },
      { gamescopePath: "/usr/bin/gamescope" },
      "linux"
    );
    assert.deepEqual(wrappers, []);
  });

  it("sanitizes numbers and choices", () => {
    assert.deepEqual(
      sanitizeLinuxLaunchSettings({
        gamescope: {
          enabled: true,
          gameWidth: 1920.5,
          gameHeight: -1,
          outputWidth: 99999,
          fpsLimit: 144,
          upscaler: "magic",
          windowMode: "borderless",
          extraArgs: "  ",
        },
      }).gamescope,
      { enabled: true, fpsLimit: 144, windowMode: "borderless" }
    );
  });
});

describe("advanced options", () => {
  it("offloads to the dedicated GPU", () => {
    assert.deepEqual(advancedOptionsToEnv({ gpuOffload: "mesa" }), {
      DRI_PRIME: "1",
    });
    assert.deepEqual(advancedOptionsToEnv({ gpuOffload: "nvidia" }), {
      DRI_PRIME: "1",
      __NV_PRIME_RENDER_OFFLOAD: "1",
      __GLX_VENDOR_LIBRARY_NAME: "nvidia",
      __VK_LAYER_NV_optimus: "NVIDIA_only",
    });
  });

  it("overrides GAMEID, prefixing bare Steam app ids", () => {
    assert.deepEqual(advancedOptionsToEnv({ umuGameId: "1091500" }), {
      GAMEID: "umu-1091500",
    });
    assert.deepEqual(advancedOptionsToEnv({ umuGameId: "umu-egs-fn" }), {
      GAMEID: "umu-egs-fn",
    });
    assert.deepEqual(advancedOptionsToEnv({ umuGameId: "bad id;" }), {});
  });

  it("disables protonfixes and turns on verbose logs", () => {
    assert.deepEqual(
      advancedOptionsToEnv({ disableProtonFixes: true, verboseLogs: true }),
      {
        PROTONFIXES_DISABLE: "1",
        WINEDEBUG: "+fixme",
        DXVK_LOG_LEVEL: "info",
        VKD3D_DEBUG: "fixme",
      }
    );
  });

  it("sanitizes the options", () => {
    assert.deepEqual(
      sanitizeLinuxLaunchSettings({
        advanced: {
          gpuOffload: "amd",
          umuGameId: " 1091500 ",
          disableProtonFixes: "yes",
          verboseLogs: true,
        },
      }).advanced,
      { umuGameId: "1091500", verboseLogs: true }
    );
  });

  it("is merged into the launch env on Linux only", () => {
    const settings = { advanced: { gpuOffload: "mesa" as const } };
    assert.deepEqual(buildLinuxLaunchOverrides(settings, {}, "linux").env, {
      DRI_PRIME: "1",
    });
    assert.deepEqual(buildLinuxLaunchOverrides(settings, {}, "win32").env, {});
  });
});

describe("resolveEffectiveLinuxLaunchSettings", () => {
  const defaults = { proton: { wayland: true } };

  it("uses the app-wide defaults when the game has no settings", () => {
    assert.deepEqual(
      resolveEffectiveLinuxLaunchSettings(null, defaults)?.proton,
      { wayland: true }
    );
  });

  it("uses the game's own settings as a whole when it has them", () => {
    const game = { proton: { wow64: true } };
    assert.equal(resolveEffectiveLinuxLaunchSettings(game, defaults), game);
  });

  it("sanitizes stored defaults and returns null without any", () => {
    assert.deepEqual(
      resolveEffectiveLinuxLaunchSettings(undefined, {
        proton: { wayland: "yes" },
      })?.proton,
      {}
    );
    assert.equal(resolveEffectiveLinuxLaunchSettings(undefined, null), null);
  });
});
