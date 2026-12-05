import { findSystemBinary } from "@main/helpers/find-system-binary";
import { gamesSublevel, levelKeys } from "@main/level";
import { updateGameRecord } from "@main/services/game-record-updater";
import { sanitizeLinuxLaunchSettings } from "@main/services/linux-launch-env";
import type { GameShop, LinuxLaunchSettings } from "@types";
import { registerEvent } from "../register-event";

const updateGameLinuxLaunchSettings = async (
  _event: Electron.IpcMainInvokeEvent,
  shop: GameShop,
  objectId: string,
  settings: unknown
): Promise<LinuxLaunchSettings | null> => {
  const gameKey = levelKeys.game(shop, objectId);
  const game = await gamesSublevel.get(gameKey);
  if (!game) return null;

  // null goes back to the app-wide defaults.
  const linuxLaunch =
    settings === null ? null : sanitizeLinuxLaunchSettings(settings);
  await updateGameRecord(gameKey, { linuxLaunch });
  return linuxLaunch;
};

// Like the other compatibility events, only registered on Linux.
if (process.platform === "linux") {
  registerEvent("updateGameLinuxLaunchSettings", updateGameLinuxLaunchSettings);
  registerEvent(
    "isGamescopeAvailable",
    () => findSystemBinary("gamescope") !== null
  );
}
