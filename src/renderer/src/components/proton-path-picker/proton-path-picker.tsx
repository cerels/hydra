import { useMemo } from "react";
import type { ProtonVersion } from "@types";
import { SelectField } from "../select-field/select-field";
import "./proton-path-picker.scss";

export interface ProtonPathPickerProps {
  versions: ProtonVersion[];
  selectedPath: string;
  onChange: (value: string) => void;
  autoLabel: string;
  autoSourceDescription: string;
  steamSourceDescription: string;
  compatibilityToolsSourceDescription: string;
}

const AUTO_PROTON_PATH = "";

const getProtonSourceDescription = (
  source: ProtonVersion["source"],
  versionPath: string,
  steamSourceDescription: string,
  compatibilityToolsSourceDescription: string
) => {
  if (source === "heroic") return "Installed by Heroic Games Launcher";
  if (source === "hydra") return "Installed by Hydra";

  if (
    source === "compatibility_tools" ||
    versionPath.includes("compatibilitytools.d")
  ) {
    return compatibilityToolsSourceDescription;
  }

  return steamSourceDescription;
};

const getPathBasename = (path: string) =>
  path.split("/").findLast((segment) => segment.length > 0) ?? path;

export function ProtonPathPicker({
  versions,
  selectedPath,
  onChange,
  autoLabel,
  autoSourceDescription,
  steamSourceDescription,
  compatibilityToolsSourceDescription,
}: Readonly<ProtonPathPickerProps>) {
  const selectedVersion = versions.find(
    (version) => version.path === selectedPath
  );

  const isSelectedPathMissing =
    selectedPath !== AUTO_PROTON_PATH && !selectedVersion;

  const options = useMemo(() => {
    const versionOptions = versions.map((version) => ({
      key: version.path,
      value: version.path,
      label: version.name,
    }));

    // Keep a saved version visible even if it is no longer installed,
    // so the dropdown never silently shows a different selection.
    const missingOption = isSelectedPathMissing
      ? [
          {
            key: selectedPath,
            value: selectedPath,
            label: getPathBasename(selectedPath),
          },
        ]
      : [];

    return [
      { key: "auto", value: AUTO_PROTON_PATH, label: autoLabel },
      ...missingOption,
      ...versionOptions,
    ];
  }, [versions, autoLabel, selectedPath, isSelectedPathMissing]);

  const selectedDescription = selectedVersion
    ? getProtonSourceDescription(
        selectedVersion.source,
        selectedVersion.path,
        steamSourceDescription,
        compatibilityToolsSourceDescription
      )
    : autoSourceDescription;

  return (
    <div className="proton-path-picker">
      <SelectField
        className="proton-path-picker__select"
        value={selectedPath}
        options={options}
        onChange={(event) => onChange(event.target.value)}
      />

      {!isSelectedPathMissing && (
        <p className="proton-path-picker__description">{selectedDescription}</p>
      )}
    </div>
  );
}
