import React, { useMemo } from 'react';
import {
  computeAtomClearance,
  parseChemfig,
  parseChemLabelParts,
  type ChemBond,
  type ChemNode,
} from '../utils/chemfig';

interface ChemfigSvgProps {
  source: string;
  display?: boolean;
  className?: string;
}

const FONT_SIZE = 15;
const SUB_FONT_SIZE = 10.5;
const STROKE_WIDTH = 1.6;
const DOUBLE_OFFSET = 2.6;
const TRIPLE_OFFSET = 3.2;
const WEDGE_HALF_WIDTH = 4.2;

function renderBond(
  bond: ChemBond,
  nodes: ChemNode[],
  idx: number,
): React.ReactNode {
  const a = nodes[bond.from];
  const b = nodes[bond.to];
  if (!a || !b) return null;

  const rawDx = b.x - a.x;
  const rawDy = b.y - a.y;
  const len = Math.hypot(rawDx, rawDy);
  if (len < 1e-3) return null;

  const ux = rawDx / len;
  const uy = rawDy / len;
  const nx = -uy;
  const ny = ux;

  const trimA = computeAtomClearance(a, ux, uy, FONT_SIZE);
  const trimB = computeAtomClearance(b, -ux, -uy, FONT_SIZE);
  const maxTrim = len * 0.45;

  const x1 = a.x + ux * Math.min(trimA, maxTrim);
  const y1 = a.y + uy * Math.min(trimA, maxTrim);
  const x2 = b.x - ux * Math.min(trimB, maxTrim);
  const y2 = b.y - uy * Math.min(trimB, maxTrim);

  switch (bond.type) {
    case 'none':
      return null;

    case 'dotted':
      return (
        <line
          key={`b-${idx}`}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="currentColor"
          strokeWidth={STROKE_WIDTH}
          strokeDasharray="2.5 3"
          strokeLinecap="round"
        />
      );

    case 'double':
      return (
        <g key={`b-${idx}`}>
          <line
            x1={x1 + nx * DOUBLE_OFFSET}
            y1={y1 + ny * DOUBLE_OFFSET}
            x2={x2 + nx * DOUBLE_OFFSET}
            y2={y2 + ny * DOUBLE_OFFSET}
            stroke="currentColor"
            strokeWidth={STROKE_WIDTH * 0.92}
            strokeLinecap="round"
          />
          <line
            x1={x1 - nx * DOUBLE_OFFSET}
            y1={y1 - ny * DOUBLE_OFFSET}
            x2={x2 - nx * DOUBLE_OFFSET}
            y2={y2 - ny * DOUBLE_OFFSET}
            stroke="currentColor"
            strokeWidth={STROKE_WIDTH * 0.92}
            strokeLinecap="round"
          />
        </g>
      );

    case 'triple':
      return (
        <g key={`b-${idx}`}>
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="currentColor"
            strokeWidth={STROKE_WIDTH * 0.88}
            strokeLinecap="round"
          />
          <line
            x1={x1 + nx * TRIPLE_OFFSET}
            y1={y1 + ny * TRIPLE_OFFSET}
            x2={x2 + nx * TRIPLE_OFFSET}
            y2={y2 + ny * TRIPLE_OFFSET}
            stroke="currentColor"
            strokeWidth={STROKE_WIDTH * 0.88}
            strokeLinecap="round"
          />
          <line
            x1={x1 - nx * TRIPLE_OFFSET}
            y1={y1 - ny * TRIPLE_OFFSET}
            x2={x2 - nx * TRIPLE_OFFSET}
            y2={y2 - ny * TRIPLE_OFFSET}
            stroke="currentColor"
            strokeWidth={STROKE_WIDTH * 0.88}
            strokeLinecap="round"
          />
        </g>
      );

    case 'wedge':
    case 'wedge-rev': {
      const tipX = bond.type === 'wedge' ? x1 : x2;
      const tipY = bond.type === 'wedge' ? y1 : y2;
      const baseX = bond.type === 'wedge' ? x2 : x1;
      const baseY = bond.type === 'wedge' ? y2 : y1;
      const pts = [
        `${tipX.toFixed(1)},${tipY.toFixed(1)}`,
        `${(baseX + nx * WEDGE_HALF_WIDTH).toFixed(1)},${(baseY + ny * WEDGE_HALF_WIDTH).toFixed(1)}`,
        `${(baseX - nx * WEDGE_HALF_WIDTH).toFixed(1)},${(baseY - ny * WEDGE_HALF_WIDTH).toFixed(1)}`,
      ].join(' ');
      return (
        <polygon
          key={`b-${idx}`}
          points={pts}
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={0.6}
          strokeLinejoin="round"
        />
      );
    }

    case 'dash-wedge':
    case 'dash-wedge-rev': {
      const steps = 5;
      const rev = bond.type === 'dash-wedge-rev';
      const lines: React.ReactNode[] = [];
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps;
        const f = rev ? 1 - t : t;
        const cx = x1 + (x2 - x1) * t;
        const cy = y1 + (y2 - y1) * t;
        const hw = WEDGE_HALF_WIDTH * f;
        lines.push(
          <line
            key={`b-${idx}-${s}`}
            x1={cx + nx * hw}
            y1={cy + ny * hw}
            x2={cx - nx * hw}
            y2={cy - ny * hw}
            stroke="currentColor"
            strokeWidth={1.3}
            strokeLinecap="round"
          />,
        );
      }
      return <g key={`b-${idx}`}>{lines}</g>;
    }

    default:
      return (
        <line
          key={`b-${idx}`}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="currentColor"
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
        />
      );
  }
}

function renderAtomLabel(node: ChemNode): React.ReactNode {
  if (node.isAnchor || !node.label) return null;
  const parts = parseChemLabelParts(node.label);

  return (
    <text
      key={`n-${node.id}`}
      x={node.x}
      y={node.y + FONT_SIZE * 0.34}
      textAnchor="middle"
      fill="currentColor"
      fontSize={FONT_SIZE}
      fontWeight={600}
      fontFamily="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    >
      {parts.map((p, i) => {
        if (p.kind === 'sub') {
          return (
            <tspan key={i} fontSize={SUB_FONT_SIZE} dy="3.5">
              {p.text}
            </tspan>
          );
        }
        if (p.kind === 'sup') {
          return (
            <tspan key={i} fontSize={SUB_FONT_SIZE} dy="-5.5">
              {p.text}
            </tspan>
          );
        }
        const prevKind = i > 0 ? parts[i - 1].kind : 'base';
        const resetDy = prevKind === 'sub' ? '-3.5' : prevKind === 'sup' ? '5.5' : undefined;
        return (
          <tspan key={i} dy={resetDy}>
            {p.text}
          </tspan>
        );
      })}
    </text>
  );
}

export function ChemfigSvg({ source, display = false, className = '' }: ChemfigSvgProps) {
  const graph = useMemo(() => parseChemfig(source), [source]);

  if (!graph) {
    return (
      <code className="font-mono text-xs text-rose-700 dark:text-rose-300 break-all">
        {`\\chemfig{${source}}`}
      </code>
    );
  }

  const pad = 8;
  const minX = graph.bounds.minX - pad;
  const minY = graph.bounds.minY - pad;
  const width = Math.max(24, graph.bounds.maxX - graph.bounds.minX + pad * 2);
  const height = Math.max(24, graph.bounds.maxY - graph.bounds.minY + pad * 2);

  return (
    <span
      className={
        display
          ? `inline-flex items-center justify-center align-middle max-w-full overflow-x-auto py-0.5 ${className}`
          : `inline-flex items-center align-middle max-w-full overflow-x-auto ${className}`
      }
      role="img"
      aria-label={`Chemical structure: ${source}`}
    >
      <svg
        width={width}
        height={height}
        viewBox={`${minX.toFixed(1)} ${minY.toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}`}
        className="max-w-full h-auto shrink-0 select-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g>{graph.bonds.map((bond, idx) => renderBond(bond, graph.nodes, idx))}</g>
        <g>{graph.nodes.map((node) => renderAtomLabel(node))}</g>
      </svg>
    </span>
  );
}
