import { useTranslation } from "react-i18next";
import { PlusIcon, TrashIcon } from "@primer/octicons-react";

import { Button, TextField } from "@renderer/components";
import {
  MAX_LINUX_ENV_VARIABLES,
  RESERVED_LINUX_ENV_KEYS,
  isValidLinuxEnvName,
} from "@shared";
import type { LinuxLaunchEnvVariable } from "@types";

import type { LinuxLaunchCardProps } from "./linux-launch-section";
import { useEditableRows } from "./use-editable-rows";

export function EnvVariablesCard({
  settings,
  onChange,
}: Readonly<LinuxLaunchCardProps>) {
  const { t } = useTranslation("game_details");
  const { rows, setRows, withId, strip } =
    useEditableRows<LinuxLaunchEnvVariable>(settings.envVariables);

  const save = (next: typeof rows) =>
    onChange({ envVariables: strip(next).filter((row) => row.key.trim()) });

  const keyError = (key: string) => {
    const name = key.trim();
    if (!name) return undefined;
    if (!isValidLinuxEnvName(name)) {
      return t("linux_launch_env_invalid", {
        defaultValue: "Use letters, digits and _, not starting with a digit",
      });
    }
    if (RESERVED_LINUX_ENV_KEYS.has(name)) {
      return t("linux_launch_env_reserved", {
        defaultValue: "Set by Hydra's prefix and Proton options; ignored here",
      });
    }
    return undefined;
  };

  const update = (rowId: number, patch: Partial<LinuxLaunchEnvVariable>) =>
    setRows((current) =>
      current.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row))
    );

  const remove = (rowId: number) => {
    const next = rows.filter((row) => row.rowId !== rowId);
    setRows(next);
    void save(next);
  };

  return (
    <div className="linux-launch-section__card">
      <div className="linux-launch-section__card-header">
        <span className="linux-launch-section__label">
          {t("linux_launch_env_title", {
            defaultValue: "Environment variables",
          })}
        </span>
        <Button
          type="button"
          theme="outline"
          disabled={rows.length >= MAX_LINUX_ENV_VARIABLES}
          onClick={() =>
            setRows((current) => [...current, withId({ key: "", value: "" })])
          }
        >
          <PlusIcon />
          {t("linux_launch_add", { defaultValue: "Add" })}
        </Button>
      </div>

      {rows.length === 0 && (
        <p className="linux-launch-section__empty">
          {t("linux_launch_env_empty", {
            defaultValue: "For example DXVK_HUD=fps or PROTON_ENABLE_WAYLAND=1",
          })}
        </p>
      )}

      {rows.map((row) => (
        <div key={row.rowId} className="linux-launch-section__row">
          <TextField
            theme="dark"
            value={row.key}
            placeholder={t("linux_launch_env_name", { defaultValue: "Name" })}
            error={keyError(row.key)}
            onChange={(event) => update(row.rowId, { key: event.target.value })}
            onBlur={() => void save(rows)}
            spellCheck={false}
          />
          <TextField
            theme="dark"
            value={row.value}
            placeholder={t("linux_launch_env_value", { defaultValue: "Value" })}
            onChange={(event) =>
              update(row.rowId, { value: event.target.value })
            }
            onBlur={() => void save(rows)}
            spellCheck={false}
          />
          <Button
            type="button"
            theme="outline"
            title={t("linux_launch_remove", { defaultValue: "Remove" })}
            onClick={() => remove(row.rowId)}
          >
            <TrashIcon />
          </Button>
        </div>
      ))}
    </div>
  );
}
