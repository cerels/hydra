import { useTranslation } from "react-i18next";
import { PlusIcon, TrashIcon } from "@primer/octicons-react";

import { Button, TextField } from "@renderer/components";
import { MAX_LINUX_WRAPPERS } from "@shared";
import type { LinuxLaunchWrapper } from "@types";

import type { LinuxLaunchCardProps } from "./linux-launch-section";
import { useEditableRows } from "./use-editable-rows";

export function WrappersCard({
  settings,
  onChange,
}: Readonly<LinuxLaunchCardProps>) {
  const { t } = useTranslation("game_details");
  const { rows, setRows, withId, strip } = useEditableRows<LinuxLaunchWrapper>(
    settings.wrappers
  );

  const save = (next: typeof rows) =>
    onChange({ wrappers: strip(next).filter((row) => row.command.trim()) });

  const update = (rowId: number, patch: Partial<LinuxLaunchWrapper>) =>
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
        <div>
          <span className="linux-launch-section__label">
            {t("linux_launch_wrappers_title", { defaultValue: "Wrappers" })}
          </span>
          <p className="linux-launch-section__hint">
            {t("linux_launch_wrappers_hint", {
              defaultValue:
                "Run in order around the game, the first one outermost. GameMode and MangoHud are added for you when enabled above.",
            })}
          </p>
        </div>
        <Button
          type="button"
          theme="outline"
          disabled={rows.length >= MAX_LINUX_WRAPPERS}
          onClick={() =>
            setRows((current) => [
              ...current,
              withId({ command: "", args: "" }),
            ])
          }
        >
          <PlusIcon />
          {t("linux_launch_add", { defaultValue: "Add" })}
        </Button>
      </div>

      {rows.map((row) => (
        <div key={row.rowId} className="linux-launch-section__row">
          <TextField
            theme="dark"
            value={row.command}
            placeholder={t("linux_launch_wrapper_command", {
              defaultValue: "Command",
            })}
            onChange={(event) =>
              update(row.rowId, { command: event.target.value })
            }
            onBlur={() => void save(rows)}
            spellCheck={false}
          />
          <TextField
            theme="dark"
            value={row.args}
            placeholder={t("linux_launch_wrapper_args", {
              defaultValue: "Arguments",
            })}
            onChange={(event) =>
              update(row.rowId, { args: event.target.value })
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
