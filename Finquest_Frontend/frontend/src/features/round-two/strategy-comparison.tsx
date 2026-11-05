"use client";

import type { RoundTwoBorrower, StrategyRecord } from "@/types/api";
import { formatAmount, formatUnits, toUnits, ZERO } from "./cart-line/money";

export type StrategyComparison = {
  strategies: StrategyRecord[];
  differences: { from_strategy_id: string; to_strategy_id: string; allocated_delta: string | number; reserve_delta: string | number }[];
  future_outcomes_included: boolean;
};

function delta(value: string | number | undefined, unit: string) {
  if (value === undefined) return "—";
  const units = toUnits(String(value));
  if (units == null) return String(value);
  return `${units > ZERO ? "+" : ""}${formatUnits(units)} ${unit}`;
}

/** Side-by-side table: one column per strategy, the first column is the baseline for the differences. */
export function StrategyComparisonTable({ comparison, borrowers, unit }: { comparison: StrategyComparison; borrowers: RoundTwoBorrower[]; unit: string }) {
  const [base, ...rest] = comparison.strategies;
  if (!base) return null;
  const diff = (id: string) => comparison.differences.find((d) => d.to_strategy_id === id);
  const lineDelta = (row: StrategyRecord, key: string) => {
    const a = toUnits(base.allocations[key] ?? "0") ?? ZERO, b = toUnits(row.allocations[key] ?? "0") ?? ZERO;
    return b === a ? null : `${b > a ? "+" : ""}${formatUnits(b - a)}`;
  };
  return <div className="strategy-table-wrap">
    <table className="strategy-table">
      <caption>Saved strategies side by side. Differences are measured against “{base.name}”.</caption>
      <thead><tr><th scope="col">Line</th>{comparison.strategies.map((row, i) => <th scope="col" key={row.id}>{row.name}<small>{i === 0 ? "baseline" : `revision ${row.revision}`}</small></th>)}</tr></thead>
      <tbody>
        {borrowers.map((b) => <tr key={b.key}>
          <th scope="row">{b.name}<small>requested {formatAmount(b.requested_amount)} {unit}</small></th>
          {comparison.strategies.map((row, i) => { const d = i ? lineDelta(row, b.key) : null; return <td key={row.id}>{formatAmount(row.allocations[b.key] ?? "0")} {unit}{d ? <small>{d} vs baseline</small> : null}</td>; })}
        </tr>)}
        <tr className="is-total"><th scope="row">Total allocated</th>{comparison.strategies.map((row, i) => <td key={row.id}>{formatAmount(row.calculations.total_allocated)} {unit}{i ? <small>{delta(diff(row.id)?.allocated_delta, unit)}</small> : null}</td>)}</tr>
        <tr className="is-total"><th scope="row">Remaining treasury</th>{comparison.strategies.map((row, i) => <td key={row.id}>{formatAmount(row.calculations.remaining_treasury)} {unit}{i ? <small>{delta(diff(row.id)?.reserve_delta, unit)}</small> : null}</td>)}</tr>
      </tbody>
    </table>
    {rest.length === 0 ? <p className="empty-copy">Select at least two strategies to see differences.</p> : null}
    <p className="tool-disclaimer">{comparison.future_outcomes_included ? "" : "No future outcomes are simulated. "}This compares saved allocations only.</p>
  </div>;
}
