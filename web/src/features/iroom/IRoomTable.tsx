"use client";

import React from "react";

export interface Column<T> {
  label: string;
  cell: (row: T) => React.ReactNode;
}

/** Table shared by every IRoom tab. The first column names the record and picks it. */
export function IRoomTable<T extends { id: string }>({
  columns,
  rows,
  picked,
  onPick,
}: {
  columns: Column<T>[];
  rows: T[];
  picked: string;
  onPick: (id: string) => void;
}) {
  const [name, ...rest] = columns;
  return (
    <table className="plain tabular mt-8">
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.label} scope="col">
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} data-picked={row.id === picked}>
            <td data-wide>
              <button type="button" aria-pressed={row.id === picked} onClick={() => onPick(row.id)} className="cursor-pointer text-left">
                {name.cell(row)}
              </button>
            </td>
            {rest.map((c) => (
              <td key={c.label} data-label={c.label}>
                {c.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** First cell of a record: its code or name, and one line about it. */
export function RecordName({ title, sub }: { title: React.ReactNode; sub: React.ReactNode }) {
  return (
    <>
      <b className="underline-offset-4 hover:underline">{title}</b>
      <span className="block text-xs text-ink-2">{sub}</span>
    </>
  );
}
