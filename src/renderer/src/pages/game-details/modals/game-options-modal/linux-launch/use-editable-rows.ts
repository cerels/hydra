import { useCallback, useRef, useState } from "react";

export type EditableRow<T> = T & { rowId: number };

/**
 * Local rows for a small editable table. Rows keep a stable id for React and
 * stay on screen while half-typed, even though only complete rows are saved.
 */
export function useEditableRows<T extends object>(initial: T[] | undefined) {
  const nextId = useRef(0);
  const withId = useCallback(
    (row: T): EditableRow<T> => ({ ...row, rowId: nextId.current++ }),
    []
  );
  const [rows, setRows] = useState<EditableRow<T>[]>(() =>
    (initial ?? []).map(withId)
  );

  const strip = (list: EditableRow<T>[]): T[] =>
    list.map(({ rowId: _rowId, ...row }) => row as unknown as T);

  return { rows, setRows, withId, strip };
}
