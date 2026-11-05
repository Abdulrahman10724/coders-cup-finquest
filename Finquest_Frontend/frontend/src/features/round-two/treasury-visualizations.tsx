"use client";

type Period = { period: string; opening_balance: string; closing_balance: string; inflows: Record<string, string>; outflows: Record<string, string>; debt_repayment: string };
type GraphNode = { id: string; label: string; type: string };
type GraphEdge = { id: string; source: string; target: string; type: string; directed?: boolean; verification_status?: string };

/** Break a label into lines of about 16 characters at word boundaries; never truncates. */
export function wrapLabel(label: string, width = 16): string[] {
  const lines: string[] = [];
  for (const word of label.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && (last + " " + word).length <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.length ? lines : [label];
}

const visualNumber =(value: string) => Number.parseFloat(value) || 0;

export function CashflowTimeline({ periods, unit }: { periods: Period[]; unit: string }) {
  const values = periods.flatMap((period) => [visualNumber(period.opening_balance), visualNumber(period.closing_balance)]);
  const max = Math.max(1, ...values); const min = Math.min(0, ...values); const span = Math.max(1, max - min);
  const point = (value: string, index: number) => `${periods.length === 1 ? 50 : 8 + (index / (periods.length - 1)) * 84},${88 - ((visualNumber(value) - min) / span) * 72}`;
  return <div className="cashflow-chart">
    <svg viewBox="0 0 100 100" role="img" aria-label={`Closing balance trend across ${periods.length} periods`} preserveAspectRatio="none">
      <path className="chart-grid" d="M8 16H92 M8 52H92 M8 88H92"/>
      <polyline className="chart-line" points={periods.map((period, index) => point(period.closing_balance, index)).join(" ")}/>
      {periods.map((period, index) => { const [x, y] = point(period.closing_balance, index).split(","); return <circle key={period.period} cx={x} cy={y} r="2"/>; })}
    </svg>
    <table><caption className="sr-only">Official cash-flow values</caption><thead><tr><th>Period</th><th>Opening</th><th>Inflows</th><th>Outflows</th><th>Debt</th><th>Closing</th></tr></thead><tbody>{periods.map((period) => <tr key={period.period}><th>{period.period}</th><td>{period.opening_balance} {unit}</td><td>{Object.values(period.inflows).join(" + ") || "0"}</td><td>{Object.values(period.outflows).join(" + ") || "0"}</td><td>{period.debt_repayment}</td><td>{period.closing_balance} {unit}</td></tr>)}</tbody></table>
  </div>;
}

export function RelationshipMap({ nodes, edges, selected, onSelect }: { nodes: GraphNode[]; edges: GraphEdge[]; selected?: string; onSelect: (id: string) => void }) {
  const radius = 34;
  const positions = new Map(nodes.map((node, index) => [node.id, { x: 50 + Math.cos((index / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2) * radius, y: 50 + Math.sin((index / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2) * radius }]));
  return <div className="relationship-view">
    <svg viewBox="0 0 100 100" role="img" aria-label={`Relationship graph with ${nodes.length} entities and ${edges.length} connections`}>
      {edges.map((edge) => { const a = positions.get(edge.source); const b = positions.get(edge.target); return a && b ? <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/> : null; })}
      {nodes.map((node) => { const p = positions.get(node.id)!; return <g key={node.id} role="button" tabIndex={0} aria-label={`${node.label}, ${node.type}`} onClick={() => onSelect(node.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onSelect(node.id); }} className={selected === node.id ? "is-selected" : ""}><circle cx={p.x} cy={p.y} r="7"/><text x={p.x} y={p.y + 12} textAnchor="middle">{wrapLabel(node.label).map((line, i) => <tspan key={i} x={p.x} dy={i ? 4.6 : 0}>{line}</tspan>)}</text></g>; })}
    </svg>
    <div className="relationship-list"><h3>Accessible connection list</h3>{edges.map((edge) => <button key={edge.id} onClick={() => onSelect(edge.source)}><strong>{nodes.find((node) => node.id === edge.source)?.label ?? edge.source}</strong><span>{edge.type} → {nodes.find((node) => node.id === edge.target)?.label ?? edge.target}</span><small>{edge.verification_status ?? "status not supplied"}</small></button>)}</div>
  </div>;
}
