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
  applyLinuxWrappers,
  buildLinuxLaunchOverrides,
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
    assert.deepEqual(overrides, { env: {}, wrappers: [], ignoredKeys: [] });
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
      }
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
