import { useEffect, useId, useMemo, useRef } from 'react';
import katex from 'katex';
import {
  DIAGRAM_COLORS,
  DIAGRAM_HEIGHT,
  DIAGRAM_WIDTH,
  clipBoxByHalfPlane,
  isLatexDiagramLabel,
  resolveDiagramStroke,
  resolveDiagramTint,
  type DiagramColor,
  type DiagramElement,
  type DiagramFill,
  type EraseElement,
  type StampElement,
  type StampKey,
} from '../utils/diagram';
import {
  hasChemfigCommand,
  parseMathText,
  splitChemfigSegments,
} from '../utils/math';
import { ChemfigSvg } from './ChemfigSvg';

function DiagramKatexChunk({ latex }: { latex: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      katex.render(latex, el, {
        displayMode: false,
        output: 'html',
        throwOnError: false,
        strict: 'ignore',
        trust: false,
      });
    } catch {
      el.textContent = latex;
    }
  }, [latex]);

  return <span ref={ref} />;
}

export function DiagramLatexSpan({
  text,
  color,
  fontSize,
}: {
  text: string;
  color: string;
  fontSize: number;
}) {
  const segments = useMemo(() => {
    const hasDelims = /\$|\\\(|\\\[|<math\b/.test(text);
    if (hasDelims) {
      return parseMathText(text, false);
    }
    if (hasChemfigCommand(text)) {
      return splitChemfigSegments(text, false, 'latex');
    }
    return [{ type: 'latex' as const, value: text.trim(), display: false }];
  }, [text]);

  return (
    <div
      className="w-full h-full flex items-center justify-center gap-1 whitespace-nowrap select-none pointer-events-none overflow-visible font-semibold"
      style={{
        color,
        fontSize: `${fontSize}px`,
        lineHeight: 1.15,
      }}
    >
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <span key={idx}>{seg.value}</span>;
        }
        if (seg.type === 'chemfig') {
          return <ChemfigSvg key={idx} source={seg.value} display={false} />;
        }
        if (seg.type === 'latex') {
          return <DiagramKatexChunk key={idx} latex={seg.value} />;
        }
        return <span key={idx}>{seg.value}</span>;
      })}
    </div>
  );
}

interface StampGlyphProps {
  stampKey: StampKey;
  w: number;
  h: number;
  stroke: string;
  fill: string;
  strokeWidth?: number;
  dash?: string;
  isDark?: boolean;
}

/**
 * Pure declarative SVG primitive renderer for JEE textbook stamps.
 * Rendered centered around (0, 0) spanning [-w/2, w/2] × [-h/2, h/2].
 */
export function StampGlyph({
  stampKey,
  w,
  h,
  stroke,
  fill,
  strokeWidth = 1.8,
  dash,
  isDark = false,
}: StampGlyphProps) {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(hw, hh);

  switch (stampKey) {
    case 'hollow_sphere':
      return (
        <g>
          <circle
            cx={0}
            cy={0}
            r={r - 1}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
          <ellipse
            cx={0}
            cy={0}
            rx={r - 1}
            ry={Math.max(4, (r - 1) * 0.3)}
            fill="none"
            stroke={stroke}
            strokeWidth={Math.max(1, strokeWidth * 0.65)}
            strokeDasharray="3 3"
            opacity={0.65}
          />
        </g>
      );

    case 'solid_sphere':
      return (
        <g>
          <circle
            cx={0}
            cy={0}
            r={r - 1}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
          <ellipse
            cx={0}
            cy={0}
            rx={r - 1}
            ry={Math.max(4, (r - 1) * 0.28)}
            fill="none"
            stroke={stroke}
            strokeWidth={Math.max(1, strokeWidth * 0.6)}
            strokeDasharray="3 2.5"
            opacity={0.7}
          />
          <circle cx={-r * 0.28} cy={-r * 0.28} r={Math.max(1.5, r * 0.09)} fill={stroke} opacity={0.35} />
        </g>
      );

    case 'hollow_hemi': {
      const rx = hw - 1;
      const baseY = hh * 0.62;
      const domeH = baseY + hh - 2;
      const ryBase = Math.max(4, rx * 0.2);
      return (
        <g>
          <path
            d={`M ${-rx} ${baseY} A ${rx} ${domeH} 0 0 1 ${rx} ${baseY}`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
          <ellipse
            cx={0}
            cy={baseY}
            rx={rx}
            ry={ryBase}
            fill="none"
            stroke={stroke}
            strokeWidth={Math.max(1.1, strokeWidth * 0.72)}
            strokeDasharray="3 2.5"
          />
        </g>
      );
    }

    case 'solid_hemi': {
      const rx = hw - 1;
      const baseY = hh * 0.62;
      const domeH = baseY + hh - 2;
      const ryBase = Math.max(4, rx * 0.2);
      return (
        <g>
          <path
            d={`M ${-rx} ${baseY} A ${rx} ${domeH} 0 0 1 ${rx} ${baseY} A ${rx} ${ryBase} 0 0 1 ${-rx} ${baseY} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
          <path
            d={`M ${-rx} ${baseY} A ${rx} ${ryBase} 0 0 0 ${rx} ${baseY}`}
            fill="none"
            stroke={stroke}
            strokeWidth={Math.max(1, strokeWidth * 0.65)}
            strokeDasharray="3 2.5"
            opacity={0.75}
          />
        </g>
      );
    }

    case 'com_dot':
      return (
        <g>
          <circle cx={0} cy={0} r={Math.max(3, r * 0.42)} fill={stroke} />
          <circle
            cx={0}
            cy={0}
            r={Math.max(5, r * 0.85)}
            fill="none"
            stroke={stroke}
            strokeWidth={1.1}
            opacity={0.6}
          />
          <line x1={-r} y1={0} x2={-r * 0.55} y2={0} stroke={stroke} strokeWidth={1.1} />
          <line x1={r * 0.55} y1={0} x2={r} y2={0} stroke={stroke} strokeWidth={1.1} />
          <line x1={0} y1={-r} x2={0} y2={-r * 0.55} stroke={stroke} strokeWidth={1.1} />
          <line x1={0} y1={r * 0.55} x2={0} y2={r} stroke={stroke} strokeWidth={1.1} />
        </g>
      );

    case 'disc_wheel':
      return (
        <g>
          <circle
            cx={0}
            cy={0}
            r={r - 1}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
          <circle cx={0} cy={0} r={Math.max(2, r * 0.12)} fill={stroke} />
          <line x1={0} y1={0} x2={r - 2} y2={0} stroke={stroke} strokeWidth={1.1} opacity={0.6} />
        </g>
      );

    case 'ring_annulus': {
      const innerR = Math.max(4, (r - 1) * 0.56);
      return (
        <g>
          <path
            d={`M ${-(r - 1)} 0 A ${r - 1} ${r - 1} 0 1 0 ${r - 1} 0 A ${r - 1} ${r - 1} 0 1 0 ${-(r - 1)} 0 Z M ${-innerR} 0 A ${innerR} ${innerR} 0 1 1 ${innerR} 0 A ${innerR} ${innerR} 0 1 1 ${-innerR} 0 Z`}
            fill={fill}
            fillRule="evenodd"
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
          <circle cx={0} cy={0} r={2} fill={stroke} />
        </g>
      );
    }

    case 'cylinder': {
      const rx = hw - 2;
      const ry = Math.max(5, Math.min(12, h * 0.15));
      const topY = -hh + ry + 1;
      const botY = hh - ry - 1;
      return (
        <g>
          <path
            d={`M ${-rx} ${topY} L ${-rx} ${botY} A ${rx} ${ry} 0 0 0 ${rx} ${botY} L ${rx} ${topY}`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
          <ellipse
            cx={0}
            cy={topY}
            rx={rx}
            ry={ry}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
          <path
            d={`M ${-rx} ${botY} A ${rx} ${ry} 0 0 1 ${rx} ${botY}`}
            fill="none"
            stroke={stroke}
            strokeWidth={Math.max(1, strokeWidth * 0.6)}
            strokeDasharray="3 3"
            opacity={0.6}
          />
        </g>
      );
    }

    case 'solid_cone': {
      const rx = hw - 2;
      const baseY = hh - 9;
      const ry = Math.max(4, Math.min(10, h * 0.12));
      const apexY = -hh + 2;
      return (
        <g>
          <path
            d={`M 0 ${apexY} L ${rx} ${baseY} A ${rx} ${ry} 0 0 1 ${-rx} ${baseY} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
          <path
            d={`M ${-rx} ${baseY} A ${rx} ${ry} 0 0 1 ${rx} ${baseY}`}
            fill="none"
            stroke={stroke}
            strokeWidth={Math.max(1, strokeWidth * 0.6)}
            strokeDasharray="3 3"
            opacity={0.65}
          />
        </g>
      );
    }

    case 'rod_bar':
      return (
        <rect
          x={-hw + 1}
          y={-hh + 1}
          width={Math.max(4, w - 2)}
          height={Math.max(4, h - 2)}
          rx={2}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={dash}
        />
      );

    case 'wedge_incline':
      return (
        <g>
          <polygon
            points={`${-hw + 2},${hh - 2} ${hw - 2},${hh - 2} ${-hw + 2},${-hh + 2}`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
            strokeDasharray={dash}
          />
          <path
            d={`M ${hw - 22} ${hh - 2} A 20 20 0 0 0 ${hw - 16} ${hh - 12}`}
            fill="none"
            stroke={stroke}
            strokeWidth={1.1}
            opacity={0.75}
          />
        </g>
      );

    case 'pulley': {
      const pr = Math.max(8, Math.min(hw - 2, hh * 0.56));
      const cy = -hh + pr + 10;
      return (
        <g>
          <line x1={-hw * 0.55} y1={-hh + 2} x2={hw * 0.55} y2={-hh + 2} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={0} y1={-hh + 2} x2={0} y2={cy} stroke={stroke} strokeWidth={1.4} />
          <circle cx={0} cy={cy} r={pr} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
          <circle cx={0} cy={cy} r={2.2} fill={stroke} />
          <line x1={-pr} y1={cy} x2={-pr} y2={hh} stroke={stroke} strokeWidth={1.3} />
          <line x1={pr} y1={cy} x2={pr} y2={hh} stroke={stroke} strokeWidth={1.3} />
        </g>
      );
    }

    case 'spring': {
      const lead = Math.max(8, w * 0.12);
      const startX = -hw + lead;
      const endX = hw - lead;
      const span = endX - startX;
      const coils = 6;
      const amp = Math.max(4, hh - 3);
      let d = `M ${-hw} 0 L ${startX} 0`;
      for (let i = 0; i < coils; i++) {
        const x1 = startX + ((i + 0.25) / coils) * span;
        const x2 = startX + ((i + 0.75) / coils) * span;
        const x3 = startX + ((i + 1) / coils) * span;
        d += ` L ${x1.toFixed(1)} ${(-amp).toFixed(1)} L ${x2.toFixed(1)} ${amp.toFixed(1)} L ${x3.toFixed(1)} 0`;
      }
      d += ` L ${hw} 0`;
      return (
        <path
          d={d}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      );
    }

    case 'block_mass':
      return (
        <rect
          x={-hw + 1}
          y={-hh + 1}
          width={Math.max(6, w - 2)}
          height={Math.max(6, h - 2)}
          rx={3}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={dash}
        />
      );

    case 'pendulum': {
      const bobR = Math.max(6, Math.min(hw * 0.42, hh * 0.24));
      return (
        <g>
          <line x1={-hw * 0.65} y1={-hh + 2} x2={hw * 0.65} y2={-hh + 2} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={0} y1={-hh + 2} x2={hw * 0.35} y2={hh - bobR - 2} stroke={stroke} strokeWidth={1.5} />
          <line x1={0} y1={-hh + 2} x2={0} y2={hh - 2} stroke={stroke} strokeWidth={1} strokeDasharray="3 3" opacity={0.5} />
          <circle cx={hw * 0.35} cy={hh - bobR - 2} r={bobR} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        </g>
      );
    }

    case 'ground_hatch': {
      const lineY = -hh + 3;
      const ticks: number[] = [];
      const step = 10;
      for (let x = -hw + 4; x < hw - 2; x += step) {
        ticks.push(x);
      }
      return (
        <g>
          <line x1={-hw} y1={lineY} x2={hw} y2={lineY} stroke={stroke} strokeWidth={strokeWidth} />
          {ticks.map((x) => (
            <line
              key={x}
              x1={x}
              y1={lineY}
              x2={x - 6}
              y2={hh}
              stroke={stroke}
              strokeWidth={1.1}
              opacity={0.65}
            />
          ))}
        </g>
      );
    }

    case 'concave_mirror': {
      const ticks = [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75];
      return (
        <g>
          <path
            d={`M ${-hw * 0.3} ${-hh + 2} Q ${hw * 0.85} 0 ${-hw * 0.3} ${hh - 2}`}
            fill="none"
            stroke={stroke}
            strokeWidth={strokeWidth + 0.4}
            strokeLinecap="round"
          />
          {ticks.map((t) => {
            const y = t * hh;
            const curveX = hw * 0.28 * (1 - t * t);
            return (
              <line
                key={t}
                x1={curveX + 1}
                y1={y}
                x2={curveX + 7}
                y2={y - 4}
                stroke={stroke}
                strokeWidth={1}
                opacity={0.65}
              />
            );
          })}
        </g>
      );
    }

    case 'convex_mirror': {
      const ticks = [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75];
      return (
        <g>
          <path
            d={`M ${hw * 0.3} ${-hh + 2} Q ${-hw * 0.85} 0 ${hw * 0.3} ${hh - 2}`}
            fill="none"
            stroke={stroke}
            strokeWidth={strokeWidth + 0.4}
            strokeLinecap="round"
          />
          {ticks.map((t) => {
            const y = t * hh;
            const curveX = -hw * 0.28 * (1 - t * t);
            return (
              <line
                key={t}
                x1={curveX + 1}
                y1={y}
                x2={curveX + 7}
                y2={y - 4}
                stroke={stroke}
                strokeWidth={1}
                opacity={0.65}
              />
            );
          })}
        </g>
      );
    }

    case 'convex_lens':
      return (
        <g>
          <path
            d={`M 0 ${-hh + 2} Q ${hw * 1.15} 0 0 ${hh - 2} Q ${-hw * 1.15} 0 0 ${-hh + 2} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
          <line x1={0} y1={-hh + 2} x2={0} y2={hh - 2} stroke={stroke} strokeWidth={0.9} strokeDasharray="3 3" opacity={0.45} />
        </g>
      );

    case 'concave_lens':
      return (
        <g>
          <path
            d={`M ${-hw * 0.85} ${-hh + 2} L ${hw * 0.85} ${-hh + 2} Q ${hw * 0.1} 0 ${hw * 0.85} ${hh - 2} L ${-hw * 0.85} ${hh - 2} Q ${-hw * 0.1} 0 ${-hw * 0.85} ${-hh + 2} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <line x1={0} y1={-hh + 2} x2={0} y2={hh - 2} stroke={stroke} strokeWidth={0.9} strokeDasharray="3 3" opacity={0.45} />
        </g>
      );

    case 'resistor': {
      const startX = -hw * 0.65;
      const endX = hw * 0.65;
      const span = endX - startX;
      const zigs = 6;
      const amp = Math.max(4, hh * 0.72);
      let d = `M ${-hw} 0 L ${startX} 0`;
      for (let i = 0; i < zigs; i++) {
        const x = startX + ((i + 0.5) / zigs) * span;
        const y = i % 2 === 0 ? -amp : amp;
        d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      d += ` L ${endX} 0 L ${hw} 0`;
      return (
        <path
          d={d}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      );
    }

    case 'capacitor':
      return (
        <g>
          <line x1={-hw} y1={0} x2={-5} y2={0} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={5} y1={0} x2={hw} y2={0} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={-5} y1={-hh + 3} x2={-5} y2={hh - 3} stroke={stroke} strokeWidth={strokeWidth + 0.5} />
          <line x1={5} y1={-hh + 3} x2={5} y2={hh - 3} stroke={stroke} strokeWidth={strokeWidth + 0.5} />
        </g>
      );

    case 'battery':
      return (
        <g>
          <line x1={-hw} y1={0} x2={-6} y2={0} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={6} y1={0} x2={hw} y2={0} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={-6} y1={-hh + 2} x2={-6} y2={hh - 2} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={6} y1={-hh * 0.52} x2={6} y2={hh * 0.52} stroke={stroke} strokeWidth={strokeWidth + 1.4} />
          <text x={-14} y={-hh + 10} fontSize={10} fontWeight={700} fill={stroke} textAnchor="middle">+</text>
          <text x={15} y={-hh + 10} fontSize={10} fontWeight={700} fill={stroke} textAnchor="middle">−</text>
        </g>
      );

    case 'inductor': {
      const bumps = 4;
      const startX = -hw * 0.68;
      const endX = hw * 0.68;
      const bw = (endX - startX) / bumps;
      let d = `M ${-hw} 4 L ${startX} 4`;
      for (let i = 0; i < bumps; i++) {
        const nx = startX + (i + 1) * bw;
        d += ` A ${(bw / 2).toFixed(1)} ${Math.max(6, hh * 0.85).toFixed(1)} 0 0 1 ${nx.toFixed(1)} 4`;
      }
      d += ` L ${hw} 4`;
      return (
        <path
          d={d}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      );
    }

    case 'charge_pos':
      return (
        <g>
          <circle cx={0} cy={0} r={r - 1} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={-r * 0.45} y1={0} x2={r * 0.45} y2={0} stroke={stroke} strokeWidth={1.8} strokeLinecap="round" />
          <line x1={0} y1={-r * 0.45} x2={0} y2={r * 0.45} stroke={stroke} strokeWidth={1.8} strokeLinecap="round" />
        </g>
      );

    case 'charge_neg':
      return (
        <g>
          <circle cx={0} cy={0} r={r - 1} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={-r * 0.45} y1={0} x2={r * 0.45} y2={0} stroke={stroke} strokeWidth={1.8} strokeLinecap="round" />
        </g>
      );

    case 'circle':
      return (
        <circle
          cx={0}
          cy={0}
          r={r - 1}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={dash}
        />
      );

    case 'concentric':
      return (
        <g>
          <circle cx={0} cy={0} r={r - 1} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <circle cx={0} cy={0} r={Math.max(4, (r - 1) * 0.56)} fill="none" stroke={stroke} strokeWidth={strokeWidth * 0.9} />
          <circle cx={0} cy={0} r={2} fill={stroke} />
        </g>
      );

    case 'tangent_circle': {
      const cr = Math.min(hw * 0.58, hh - 6);
      const cx = -hw * 0.2;
      const topY = -cr;
      return (
        <g>
          <circle cx={cx} cy={0} r={cr} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={-hw + 2} y1={topY} x2={hw - 2} y2={topY} stroke={stroke} strokeWidth={strokeWidth} />
          <line x1={cx} y1={0} x2={cx} y2={topY} stroke={stroke} strokeWidth={1.2} strokeDasharray="3 2.5" />
          <rect x={cx} y={topY} width={7} height={7} fill="none" stroke={stroke} strokeWidth={1} />
          <circle cx={cx} cy={0} r={2} fill={stroke} />
        </g>
      );
    }

    case 'axes_xy':
      return (
        <g>
          <line x1={-hw + 2} y1={hh * 0.45} x2={hw - 4} y2={hh * 0.45} stroke={stroke} strokeWidth={strokeWidth * 0.9} />
          <polyline
            points={`${hw - 9},${hh * 0.45 - 4} ${hw - 3},${hh * 0.45} ${hw - 9},${hh * 0.45 + 4}`}
            fill="none"
            stroke={stroke}
            strokeWidth={strokeWidth * 0.9}
          />
          <line x1={-hw * 0.4} y1={hh - 2} x2={-hw * 0.4} y2={-hh + 4} stroke={stroke} strokeWidth={strokeWidth * 0.9} />
          <polyline
            points={`${-hw * 0.4 - 4},${-hh + 9} ${-hw * 0.4},${-hh + 3} ${-hw * 0.4 + 4},${-hh + 9}`}
            fill="none"
            stroke={stroke}
            strokeWidth={strokeWidth * 0.9}
          />
          <text x={hw - 6} y={hh * 0.45 + 12} fontSize={9} fontStyle="italic" fontWeight={700} fill={stroke}>x</text>
          <text x={-hw * 0.4 + 7} y={-hh + 10} fontSize={9} fontStyle="italic" fontWeight={700} fill={stroke}>y</text>
        </g>
      );

    case 'parabola':
      return (
        <path
          d={`M ${-hw + 4} ${-hh + 4} Q 0 ${hh * 1.65} ${hw - 4} ${-hh + 4}`}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={dash}
        />
      );

    case 'ellipse':
      return (
        <ellipse
          cx={0}
          cy={0}
          rx={Math.max(4, hw - 1)}
          ry={Math.max(4, hh - 1)}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={dash}
        />
      );

    case 'right_angle':
      return (
        <polyline
          points={`${-hw + 2},${-hh + 2} ${hw - 2},${-hh + 2} ${hw - 2},${hh - 2}`}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );

    case 'angle_arc':
      return (
        <path
          d={`M ${-hw + 4} ${hh - 3} A ${w * 0.72} ${h * 0.72} 0 0 1 ${hw - 3} ${-hh + 4}`}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      );

    case 'benzene': {
      const pts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 2;
        pts.push(`${(Math.cos(ang) * (r - 2)).toFixed(1)},${(Math.sin(ang) * (r - 2)).toFixed(1)}`);
      }
      return (
        <g>
          <polygon
            points={pts.join(' ')}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <circle cx={0} cy={0} r={Math.max(5, (r - 2) * 0.56)} fill="none" stroke={stroke} strokeWidth={1.3} />
        </g>
      );
    }

    case 'cyclohexane': {
      const pts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 2;
        pts.push(`${(Math.cos(ang) * (r - 2)).toFixed(1)},${(Math.sin(ang) * (r - 2)).toFixed(1)}`);
      }
      return (
        <polygon
          points={pts.join(' ')}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      );
    }

    case 'orbital_p':
      return (
        <g>
          <ellipse cx={0} cy={-hh * 0.5} rx={Math.max(5, hw * 0.76)} ry={Math.max(6, hh * 0.46)} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
          <ellipse cx={0} cy={hh * 0.5} rx={Math.max(5, hw * 0.76)} ry={Math.max(6, hh * 0.46)} fill="none" stroke={stroke} strokeWidth={strokeWidth} />
          <text x={0} y={-hh * 0.42} fontSize={10} fontWeight={700} fill={stroke} textAnchor="middle">+</text>
          <text x={0} y={hh * 0.58} fontSize={10} fontWeight={700} fill={stroke} textAnchor="middle">−</text>
        </g>
      );

    case 'energy_curve':
      return (
        <g>
          <line x1={-hw + 4} y1={hh - 4} x2={hw - 4} y2={hh - 4} stroke={stroke} strokeWidth={1.2} opacity={0.7} />
          <line x1={-hw + 4} y1={hh - 4} x2={-hw + 4} y2={-hh + 4} stroke={stroke} strokeWidth={1.2} opacity={0.7} />
          <path
            d={`M ${-hw + 8} ${hh * 0.1} C ${-hw * 0.35} ${hh * 0.1}, ${-hw * 0.2} ${-hh + 6}, 0 ${-hh + 10} C ${hw * 0.22} ${-hh + 10}, ${hw * 0.38} ${hh * 0.42}, ${hw - 8} ${hh * 0.42}`}
            fill="none"
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </g>
      );

    case 'rect':
      return (
        <rect
          x={-hw + 1}
          y={-hh + 1}
          width={Math.max(6, w - 2)}
          height={Math.max(6, h - 2)}
          rx={3}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={dash}
        />
      );

    case 'triangle':
      return (
        <polygon
          points={`0,${-hh + 2} ${hw - 2},${hh - 2} ${-hw + 2},${hh - 2}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      );

    // --- 3D Solids ---
    case 'cube_3d': {
      const s = Math.min(w, h) * 0.62;
      const dx = s * 0.36;
      const dy = s * 0.28;
      const x0 = -s / 2 - dx / 2;
      const y0 = -s / 2 + dy / 2;
      return (
        <g stroke={stroke} strokeLinejoin="round">
          <rect x={x0} y={y0} width={s} height={s} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <polygon points={`${x0},${y0} ${x0 + dx},${y0 - dy} ${x0 + s + dx},${y0 - dy} ${x0 + s},${y0}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <polygon points={`${x0 + s},${y0} ${x0 + s + dx},${y0 - dy} ${x0 + s + dx},${y0 + s - dy} ${x0 + s},${y0 + s}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <line x1={x0} y1={y0 + s} x2={x0 + dx} y2={y0 + s - dy} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
          <line x1={x0 + dx} y1={y0 - dy} x2={x0 + dx} y2={y0 + s - dy} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
          <line x1={x0 + dx} y1={y0 + s - dy} x2={x0 + s + dx} y2={y0 + s - dy} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
        </g>
      );
    }

    case 'cuboid_3d': {
      const bw = w * 0.72;
      const bh = h * 0.64;
      const dx = w * 0.22;
      const dy = h * 0.26;
      const x0 = -hw + 2;
      const y0 = -hh + dy + 2;
      return (
        <g stroke={stroke} strokeLinejoin="round">
          <rect x={x0} y={y0} width={bw} height={bh} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <polygon points={`${x0},${y0} ${x0 + dx},${y0 - dy} ${x0 + bw + dx},${y0 - dy} ${x0 + bw},${y0}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <polygon points={`${x0 + bw},${y0} ${x0 + bw + dx},${y0 - dy} ${x0 + bw + dx},${y0 + bh - dy} ${x0 + bw},${y0 + bh}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <line x1={x0} y1={y0 + bh} x2={x0 + dx} y2={y0 + bh - dy} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
          <line x1={x0 + dx} y1={y0 - dy} x2={x0 + dx} y2={y0 + bh - dy} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
          <line x1={x0 + dx} y1={y0 + bh - dy} x2={x0 + bw + dx} y2={y0 + bh - dy} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
        </g>
      );
    }

    case 'hollow_cylinder': {
      const rx = hw - 2;
      const irx = rx * 0.56;
      const ry = Math.max(5, Math.min(11, h * 0.14));
      const iry = ry * 0.56;
      const topY = -hh + ry + 1;
      const botY = hh - ry - 1;
      return (
        <g stroke={stroke}>
          <path d={`M ${-rx} ${topY} L ${-rx} ${botY} A ${rx} ${ry} 0 0 0 ${rx} ${botY} L ${rx} ${topY}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <ellipse cx={0} cy={topY} rx={rx} ry={ry} fill={fill} strokeWidth={strokeWidth} />
          <ellipse cx={0} cy={topY} rx={irx} ry={iry} fill="none" strokeWidth={strokeWidth * 0.85} />
          <line x1={-irx} y1={topY} x2={-irx} y2={botY} strokeWidth={strokeWidth * 0.6} strokeDasharray="3 2.5" opacity={0.55} />
          <line x1={irx} y1={topY} x2={irx} y2={botY} strokeWidth={strokeWidth * 0.6} strokeDasharray="3 2.5" opacity={0.55} />
          <path d={`M ${-rx} ${botY} A ${rx} ${ry} 0 0 1 ${rx} ${botY}`} fill="none" strokeWidth={strokeWidth * 0.6} strokeDasharray="3 2.5" opacity={0.55} />
        </g>
      );
    }

    case 'hollow_cone': {
      const rx = hw - 2;
      const baseY = hh - 9;
      const ry = Math.max(4, Math.min(10, h * 0.12));
      const apexY = -hh + 2;
      return (
        <g stroke={stroke}>
          <path d={`M 0 ${apexY} L ${rx} ${baseY} A ${rx} ${ry} 0 0 1 ${-rx} ${baseY} Z`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <path d={`M ${-rx} ${baseY} A ${rx} ${ry} 0 0 1 ${rx} ${baseY}`} fill="none" strokeWidth={strokeWidth * 0.7} strokeDasharray="3 2.5" opacity={0.75} />
          <line x1={0} y1={apexY} x2={0} y2={baseY} strokeWidth={strokeWidth * 0.55} strokeDasharray="2.5 2.5" opacity={0.45} />
        </g>
      );
    }

    case 'frustum_cone': {
      const rTop = hw * 0.52;
      const rBot = hw - 2;
      const topY = -hh + 9;
      const botY = hh - 9;
      const ryT = Math.max(3, rTop * 0.24);
      const ryB = Math.max(4, rBot * 0.22);
      return (
        <g stroke={stroke}>
          <path d={`M ${-rTop} ${topY} L ${-rBot} ${botY} A ${rBot} ${ryB} 0 0 0 ${rBot} ${botY} L ${rTop} ${topY}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <ellipse cx={0} cy={topY} rx={rTop} ry={ryT} fill={fill} strokeWidth={strokeWidth} />
          <path d={`M ${-rBot} ${botY} A ${rBot} ${ryB} 0 0 1 ${rBot} ${botY}`} fill="none" strokeWidth={strokeWidth * 0.6} strokeDasharray="3 2.5" opacity={0.6} />
        </g>
      );
    }

    case 'square_pyramid': {
      const apex = `0,${-hh + 2}`;
      const fl = `${-hw + 4},${hh - 4}`;
      const fr = `${hw * 0.42},${hh - 4}`;
      const br = `${hw - 4},${hh - 18}`;
      return (
        <g stroke={stroke} strokeLinejoin="round">
          <polygon points={`${apex} ${fl} ${fr} ${br}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <line x1={0} y1={-hh + 2} x2={hw * 0.42} y2={hh - 4} strokeWidth={strokeWidth} />
          <line x1={-hw + 4} y1={hh - 4} x2={-hw * 0.42} y2={hh - 18} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
          <line x1={-hw * 0.42} y1={hh - 18} x2={hw - 4} y2={hh - 18} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
          <line x1={0} y1={-hh + 2} x2={-hw * 0.42} y2={hh - 18} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
        </g>
      );
    }

    case 'tetrahedron_3d':
      return (
        <g stroke={stroke} strokeLinejoin="round">
          <polygon points={`0,${-hh + 2} ${-hw + 4},${hh - 8} ${hw * 0.16},${hh - 2} ${hw - 4},${hh - 12}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <line x1={0} y1={-hh + 2} x2={hw * 0.16} y2={hh - 2} strokeWidth={strokeWidth} />
          <line x1={-hw + 4} y1={hh - 8} x2={hw - 4} y2={hh - 12} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.65} />
        </g>
      );

    case 'triangular_prism_3d': {
      const x1 = -hw + 3;
      const dx = w * 0.42;
      const dy = h * 0.24;
      const a = `${x1},${hh - 3}`;
      const b = `${x1 + w * 0.54},${hh - 3}`;
      const c = `${x1 + w * 0.27},${-hh + dy + 2}`;
      const b2 = `${x1 + w * 0.54 + dx},${hh - 3 - dy}`;
      const c2 = `${x1 + w * 0.27 + dx},${-hh + 2}`;
      return (
        <g stroke={stroke} strokeLinejoin="round">
          <polygon points={`${a} ${b} ${c}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <polygon points={`${b} ${b2} ${c2} ${c}`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <line x1={x1} y1={hh - 3} x2={x1 + dx} y2={hh - 3 - dy} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
          <line x1={x1 + dx} y1={hh - 3 - dy} x2={x1 + w * 0.54 + dx} y2={hh - 3 - dy} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
          <line x1={x1 + dx} y1={hh - 3 - dy} x2={x1 + w * 0.27 + dx} y2={-hh + 2} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.6} />
        </g>
      );
    }

    case 'torus_3d':
      return (
        <g stroke={stroke}>
          <ellipse cx={0} cy={0} rx={hw - 2} ry={hh - 2} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <path d={`M ${-hw * 0.44} ${-2} Q 0 ${hh * 0.42} ${hw * 0.44} ${-2}`} fill="none" strokeWidth={strokeWidth} />
          <path d={`M ${-hw * 0.34} ${5} Q 0 ${-hh * 0.28} ${hw * 0.34} ${5}`} fill="none" strokeWidth={strokeWidth * 0.85} />
        </g>
      );

    case 'ellipsoid_3d':
      return (
        <g stroke={stroke}>
          <ellipse cx={0} cy={0} rx={hw - 2} ry={hh - 2} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <ellipse cx={0} cy={0} rx={hw - 2} ry={(hh - 2) * 0.32} fill="none" strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.65} />
          <ellipse cx={0} cy={0} rx={(hw - 2) * 0.32} ry={hh - 2} fill="none" strokeWidth={strokeWidth * 0.6} strokeDasharray="3 2.5" opacity={0.55} />
        </g>
      );

    case 'sphere_cavity':
      return (
        <g stroke={stroke}>
          <circle cx={0} cy={0} r={r - 1} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <circle cx={r * 0.3} cy={-r * 0.08} r={Math.max(4, r * 0.36)} fill={isDark ? '#0f172a' : '#ffffff'} fillOpacity={0.94} strokeWidth={strokeWidth * 0.9} />
          <circle cx={0} cy={0} r={1.6} fill={stroke} />
          <circle cx={r * 0.3} cy={-r * 0.08} r={1.4} fill={stroke} />
          <line x1={0} y1={0} x2={r * 0.3} y2={-r * 0.08} strokeWidth={0.9} strokeDasharray="2 2" />
        </g>
      );

    case 'octahedron_3d':
      return (
        <g stroke={stroke} strokeLinejoin="round">
          <polygon points={`0,${-hh + 2} ${hw - 4},0 0,${hh - 2} ${-hw + 4},0`} fill={fill} strokeWidth={strokeWidth} strokeDasharray={dash} />
          <polyline points={`${-hw + 4},0 ${-hw * 0.16},${hh * 0.24} ${hw - 4},0`} fill="none" strokeWidth={strokeWidth} />
          <line x1={0} y1={-hh + 2} x2={-hw * 0.16} y2={hh * 0.24} strokeWidth={strokeWidth} />
          <line x1={0} y1={hh - 2} x2={-hw * 0.16} y2={hh * 0.24} strokeWidth={strokeWidth} />
          <polyline points={`${-hw + 4},0 ${hw * 0.16},${-hh * 0.22} ${hw - 4},0`} fill="none" strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.55} />
          <line x1={0} y1={-hh + 2} x2={hw * 0.16} y2={-hh * 0.22} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.55} />
          <line x1={0} y1={hh - 2} x2={hw * 0.16} y2={-hh * 0.22} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2.5" opacity={0.55} />
        </g>
      );

    // --- Mechanics & Fluids ---
    case 'semicircle_plate':
      return (
        <path
          d={`M ${-hw + 2} ${hh - 2} A ${hw - 2} ${h - 4} 0 0 1 ${hw - 2} ${hh - 2} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={dash}
        />
      );

    case 'semicircle_wire':
      return (
        <path
          d={`M ${-hw + 2} ${hh - 2} A ${hw - 2} ${h - 4} 0 0 1 ${hw - 2} ${hh - 2}`}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth + 0.4}
          strokeLinecap="round"
          strokeDasharray={dash}
        />
      );

    case 'quarter_circle':
      return (
        <path
          d={`M ${-hw + 2} ${hh - 2} L ${-hw + 2} ${-hh + 2} A ${w - 4} ${h - 4} 0 0 1 ${hw - 2} ${hh - 2} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      );

    case 'hinge_pin':
      return (
        <g stroke={stroke}>
          <polygon points={`0,${-hh + 6} ${hw * 0.65},${hh - 6} ${-hw * 0.65},${hh - 6}`} fill={fill} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <line x1={-hw + 2} y1={hh - 6} x2={hw - 2} y2={hh - 6} strokeWidth={strokeWidth} />
          <circle cx={0} cy={-hh + 6} r={4} fill={fill} strokeWidth={strokeWidth} />
          <circle cx={0} cy={-hh + 6} r={1.4} fill={stroke} />
        </g>
      );

    case 'roller_support':
      return (
        <g stroke={stroke}>
          <polygon points={`0,${-hh + 5} ${hw * 0.56},${hh - 13} ${-hw * 0.56},${hh - 13}`} fill={fill} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <circle cx={-hw * 0.32} cy={hh - 8} r={4} fill={fill} strokeWidth={strokeWidth * 0.85} />
          <circle cx={hw * 0.32} cy={hh - 8} r={4} fill={fill} strokeWidth={strokeWidth * 0.85} />
          <line x1={-hw + 2} y1={hh - 3} x2={hw - 2} y2={hh - 3} strokeWidth={strokeWidth} />
        </g>
      );

    case 'double_pulley': {
      const pr = Math.min(hw * 0.34, hh * 0.22);
      const cy = -hh + pr + 10;
      return (
        <g stroke={stroke}>
          <line x1={-hw * 0.7} y1={-hh + 2} x2={hw * 0.7} y2={-hh + 2} strokeWidth={strokeWidth} />
          <line x1={0} y1={-hh + 2} x2={0} y2={cy} strokeWidth={1.3} />
          <circle cx={0} cy={cy} r={pr} fill={fill} strokeWidth={strokeWidth} />
          <circle cx={0} cy={cy} r={1.8} fill={stroke} />
          <line x1={-pr} y1={cy} x2={-pr} y2={hh * 0.36} strokeWidth={1.3} />
          <line x1={pr} y1={cy} x2={pr} y2={hh * 0.6} strokeWidth={1.3} />
          <rect x={-pr - 9} y={hh * 0.36} width={18} height={16} rx={2} fill={fill} strokeWidth={strokeWidth} />
          <rect x={pr - 9} y={hh * 0.6} width={18} height={16} rx={2} fill={fill} strokeWidth={strokeWidth} />
        </g>
      );
    }

    case 'dashpot':
      return (
        <g stroke={stroke} fill="none" strokeWidth={strokeWidth}>
          <line x1={-hw} y1={0} x2={-12} y2={0} />
          <polyline points={`${-12},${-hh + 4} ${14},${-hh + 4} ${14},${hh - 4} ${-12},${hh - 4}`} />
          <line x1={2} y1={-hh + 7} x2={2} y2={hh - 7} strokeWidth={strokeWidth + 0.6} />
          <line x1={14} y1={0} x2={hw} y2={0} />
        </g>
      );

    case 'beaker_fluid':
      return (
        <g stroke={stroke}>
          <rect x={-hw + 4} y={-hh * 0.1} width={w - 8} height={hh * 1.1 - 3} fill={fill} stroke="none" />
          <polyline points={`${-hw + 4},${-hh + 3} ${-hw + 4},${hh - 3} ${hw - 4},${hh - 3} ${hw - 4},${-hh + 3}`} fill="none" strokeWidth={strokeWidth} strokeLinejoin="round" />
          <line x1={-hw + 4} y1={-hh * 0.1} x2={hw - 4} y2={-hh * 0.1} strokeWidth={strokeWidth * 0.85} strokeDasharray="3 2" />
        </g>
      );

    case 'piston_cylinder':
      return (
        <g stroke={stroke}>
          <rect x={-hw + 4} y={-hh * 0.12} width={w - 8} height={hh * 1.12 - 3} fill={fill} stroke="none" />
          <polyline points={`${-hw + 4},${-hh + 10} ${-hw + 4},${hh - 3} ${hw - 4},${hh - 3} ${hw - 4},${-hh + 10}`} fill="none" strokeWidth={strokeWidth} strokeLinejoin="round" />
          <rect x={-hw + 5} y={-hh * 0.12 - 7} width={w - 10} height={8} fill={fill} strokeWidth={strokeWidth} />
          <line x1={0} y1={-hh * 0.12 - 7} x2={0} y2={-hh + 2} strokeWidth={strokeWidth + 1.2} />
        </g>
      );

    case 'utube_manometer':
      return (
        <g stroke={stroke} fill="none">
          <path d={`M ${-hw + 8} ${-hh + 4} L ${-hw + 8} ${hh * 0.4} A ${hw - 8} ${hh * 0.56} 0 0 0 ${hw - 8} ${hh * 0.4} L ${hw - 8} ${-hh + 4}`} strokeWidth={strokeWidth} strokeLinecap="round" />
          <path d={`M ${-hw + 20} ${-hh + 4} L ${-hw + 20} ${hh * 0.36} A ${hw - 20} ${hh * 0.42} 0 0 0 ${hw - 20} ${hh * 0.36} L ${hw - 20} ${-hh + 4}`} strokeWidth={strokeWidth} strokeLinecap="round" />
          <line x1={-hw + 8} y1={-hh * 0.05} x2={-hw + 20} y2={-hh * 0.05} strokeWidth={strokeWidth} />
          <line x1={hw - 20} y1={-hh * 0.42} x2={hw - 8} y2={-hh * 0.42} strokeWidth={strokeWidth} />
        </g>
      );

    case 'venturi_pipe':
      return (
        <g stroke={stroke}>
          <path
            d={`M ${-hw + 2} ${-hh + 4} L ${-hw * 0.35} ${-hh + 4} L ${-hw * 0.16} ${-hh * 0.36} L ${hw * 0.16} ${-hh * 0.36} L ${hw * 0.35} ${-hh + 4} L ${hw - 2} ${-hh + 4} L ${hw - 2} ${hh - 4} L ${hw * 0.35} ${hh - 4} L ${hw * 0.16} ${hh * 0.36} L ${-hw * 0.16} ${hh * 0.36} L ${-hw * 0.35} ${hh - 4} L ${-hw + 2} ${hh - 4} Z`}
            fill={fill}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <line x1={-hw * 0.68} y1={0} x2={hw * 0.68} y2={0} strokeWidth={1.1} strokeDasharray="3 3" opacity={0.65} />
        </g>
      );

    case 'projectile_arc':
      return (
        <g stroke={stroke} fill="none">
          <line x1={-hw + 2} y1={hh - 4} x2={hw - 2} y2={hh - 4} strokeWidth={strokeWidth * 0.75} opacity={0.7} />
          <path d={`M ${-hw + 6} ${hh - 4} Q 0 ${-hh * 1.9} ${hw - 6} ${hh - 4}`} strokeWidth={strokeWidth} strokeDasharray="4 3" />
          <line x1={-hw + 6} y1={hh - 4} x2={-hw + 32} y2={-hh * 0.25} strokeWidth={strokeWidth} strokeLinecap="round" />
          <polyline points={`${-hw + 24},${-hh * 0.18} ${-hw + 32},${-hh * 0.25} ${-hw + 32},${-hh * 0.05}`} strokeWidth={strokeWidth * 0.85} />
        </g>
      );

    // --- Optics, EM & Modern ---
    case 'optics_prism':
      return (
        <g stroke={stroke}>
          <polygon points={`0,${-hh + 3} ${hw - 4},${hh - 4} ${-hw + 4},${hh - 4}`} fill={fill} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={dash} />
        </g>
      );

    case 'glass_slab':
      return (
        <rect x={-hw + 2} y={-hh + 2} width={w - 4} height={h - 4} rx={1.5} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={dash} />
      );

    case 'double_slit':
      return (
        <g stroke={stroke} strokeWidth={strokeWidth + 0.9} strokeLinecap="round">
          <line x1={0} y1={-hh + 2} x2={0} y2={-hh * 0.42} />
          <line x1={0} y1={-hh * 0.16} x2={0} y2={hh * 0.16} />
          <line x1={0} y1={hh * 0.42} x2={0} y2={hh - 2} />
        </g>
      );

    case 'single_slit':
      return (
        <g stroke={stroke} strokeWidth={strokeWidth + 0.9} strokeLinecap="round">
          <line x1={0} y1={-hh + 2} x2={0} y2={-hh * 0.24} />
          <line x1={0} y1={hh * 0.24} x2={0} y2={hh - 2} />
        </g>
      );

    case 'solenoid_3d': {
      const rx = 6;
      const ry = hh - 4;
      const turns = 6;
      const xStart = -hw + 8;
      const step = (w - 16) / turns;
      return (
        <g stroke={stroke} fill="none">
          <rect x={xStart} y={-ry + 4} width={w - 16} height={(ry - 4) * 2} rx={4} fill={fill} strokeWidth={strokeWidth * 0.6} opacity={0.5} />
          {Array.from({ length: turns }, (_, i) => (
            <ellipse key={i} cx={xStart + (i + 0.5) * step} cy={0} rx={rx} ry={ry - 2} strokeWidth={strokeWidth * 0.9} />
          ))}
        </g>
      );
    }

    case 'toroid_3d': {
      const ro = r - 2;
      const ri = Math.max(8, ro * 0.58);
      return (
        <g stroke={stroke} fill="none">
          <circle cx={0} cy={0} r={ro} fill={fill} strokeWidth={strokeWidth} />
          <circle cx={0} cy={0} r={ri} strokeWidth={strokeWidth} />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (Math.PI * 2 * i) / 12;
            return (
              <line
                key={i}
                x1={Math.cos(a) * ri}
                y1={Math.sin(a) * ri}
                x2={Math.cos(a) * ro}
                y2={Math.sin(a) * ro}
                strokeWidth={1.1}
              />
            );
          })}
        </g>
      );
    }

    case 'switch_key':
      return (
        <g stroke={stroke} strokeWidth={strokeWidth}>
          <line x1={-hw} y1={hh * 0.25} x2={-12} y2={hh * 0.25} />
          <line x1={12} y1={hh * 0.25} x2={hw} y2={hh * 0.25} />
          <circle cx={-12} cy={hh * 0.25} r={3} fill={fill} />
          <circle cx={12} cy={hh * 0.25} r={3} fill={fill} />
          <line x1={-10} y1={hh * 0.12} x2={12} y2={-hh + 4} strokeLinecap="round" />
        </g>
      );

    case 'diode':
      return (
        <g stroke={stroke} strokeWidth={strokeWidth}>
          <line x1={-hw} y1={0} x2={-10} y2={0} />
          <line x1={10} y1={0} x2={hw} y2={0} />
          <polygon points={`-10,${-hh + 4} 10,0 -10,${hh - 4}`} fill={fill} strokeLinejoin="round" />
          <line x1={10} y1={-hh + 4} x2={10} y2={hh - 4} strokeWidth={strokeWidth + 0.6} />
        </g>
      );

    case 'ammeter':
    case 'voltmeter':
    case 'galvanometer': {
      const sym = stampKey === 'ammeter' ? 'A' : stampKey === 'voltmeter' ? 'V' : 'G';
      const cr = Math.min(hw * 0.56, hh - 2);
      return (
        <g stroke={stroke}>
          <line x1={-hw} y1={0} x2={-cr} y2={0} strokeWidth={strokeWidth} />
          <line x1={cr} y1={0} x2={hw} y2={0} strokeWidth={strokeWidth} />
          <circle cx={0} cy={0} r={cr} fill={fill} strokeWidth={strokeWidth} />
          <text x={0} y={0.5} fontSize={Math.max(10, cr * 0.9)} fontWeight={800} fill={stroke} stroke="none" textAnchor="middle" dominantBaseline="central">
            {sym}
          </text>
        </g>
      );
    }

    case 'bulb_lamp': {
      const cr = Math.min(hw * 0.45, hh - 3);
      return (
        <g stroke={stroke} strokeWidth={strokeWidth}>
          <line x1={-hw} y1={0} x2={-cr} y2={0} />
          <line x1={cr} y1={0} x2={hw} y2={0} />
          <circle cx={0} cy={0} r={cr} fill={fill} />
          <line x1={-cr * 0.62} y1={-cr * 0.62} x2={cr * 0.62} y2={cr * 0.62} strokeWidth={strokeWidth * 0.85} />
          <line x1={cr * 0.62} y1={-cr * 0.62} x2={-cr * 0.62} y2={cr * 0.62} strokeWidth={strokeWidth * 0.85} />
        </g>
      );
    }

    case 'earth_ground':
      return (
        <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round">
          <line x1={0} y1={-hh + 2} x2={0} y2={2} />
          <line x1={-hw + 3} y1={2} x2={hw - 3} y2={2} />
          <line x1={-hw * 0.62} y1={9} x2={hw * 0.62} y2={9} />
          <line x1={-hw * 0.3} y1={16} x2={hw * 0.3} y2={16} />
        </g>
      );

    case 'bfield_in':
      return (
        <g stroke={stroke}>
          <circle cx={0} cy={0} r={r - 1} fill={fill} strokeWidth={strokeWidth} />
          <line x1={-r * 0.48} y1={-r * 0.48} x2={r * 0.48} y2={r * 0.48} strokeWidth={strokeWidth} strokeLinecap="round" />
          <line x1={r * 0.48} y1={-r * 0.48} x2={-r * 0.48} y2={r * 0.48} strokeWidth={strokeWidth} strokeLinecap="round" />
        </g>
      );

    case 'bfield_out':
      return (
        <g stroke={stroke}>
          <circle cx={0} cy={0} r={r - 1} fill={fill} strokeWidth={strokeWidth} />
          <circle cx={0} cy={0} r={Math.max(2.5, r * 0.24)} fill={stroke} stroke="none" />
        </g>
      );

    case 'bar_magnet':
      return (
        <g stroke={stroke}>
          <rect x={-hw + 2} y={-hh + 2} width={w - 4} height={h - 4} rx={2} fill={fill} strokeWidth={strokeWidth} />
          <line x1={0} y1={-hh + 2} x2={0} y2={hh - 2} strokeWidth={strokeWidth} />
          <text x={-hw * 0.5} y={0.5} fontSize={10} fontWeight={800} fill={stroke} stroke="none" textAnchor="middle" dominantBaseline="central">N</text>
          <text x={hw * 0.5} y={0.5} fontSize={10} fontWeight={800} fill={stroke} stroke="none" textAnchor="middle" dominantBaseline="central">S</text>
        </g>
      );

    // --- Waves & Thermo ---
    case 'sine_wave':
      return (
        <g stroke={stroke} fill="none">
          <line x1={-hw + 2} y1={0} x2={hw - 2} y2={0} strokeWidth={0.9} strokeDasharray="3 2.5" opacity={0.55} />
          <path
            d={`M ${-hw + 4} 0 Q ${-hw * 0.5} ${-hh * 1.45} 0 0 T ${hw - 4} 0`}
            strokeWidth={strokeWidth + 0.2}
            strokeLinecap="round"
          />
        </g>
      );

    case 'standing_wave':
      return (
        <g stroke={stroke} fill="none">
          <line x1={-hw + 2} y1={0} x2={hw - 2} y2={0} strokeWidth={0.8} strokeDasharray="2.5 2.5" opacity={0.5} />
          <path d={`M ${-hw + 4} 0 Q ${-hw * 0.5} ${-hh * 1.35} 0 0 T ${hw - 4} 0`} strokeWidth={strokeWidth} />
          <path d={`M ${-hw + 4} 0 Q ${-hw * 0.5} ${hh * 1.35} 0 0 T ${hw - 4} 0`} strokeWidth={strokeWidth * 0.8} strokeDasharray="3 2" opacity={0.8} />
          <circle cx={-hw + 4} cy={0} r={2} fill={stroke} stroke="none" />
          <circle cx={0} cy={0} r={2} fill={stroke} stroke="none" />
          <circle cx={hw - 4} cy={0} r={2} fill={stroke} stroke="none" />
        </g>
      );

    case 'organ_pipe_closed':
      return (
        <g stroke={stroke} fill="none">
          <polyline points={`${hw - 3},${-hh + 3} ${-hw + 3},${-hh + 3} ${-hw + 3},${hh - 3} ${hw - 3},${hh - 3}`} strokeWidth={strokeWidth} />
          <path d={`M ${-hw + 3} 0 Q 0 ${-hh * 0.72} ${hw - 3} ${-hh + 6}`} strokeWidth={1.3} strokeDasharray="3 2" />
          <path d={`M ${-hw + 3} 0 Q 0 ${hh * 0.72} ${hw - 3} ${hh - 6}`} strokeWidth={1.3} strokeDasharray="3 2" />
        </g>
      );

    case 'organ_pipe_open':
      return (
        <g stroke={stroke} fill="none">
          <line x1={-hw + 3} y1={-hh + 3} x2={hw - 3} y2={-hh + 3} strokeWidth={strokeWidth} />
          <line x1={-hw + 3} y1={hh - 3} x2={hw - 3} y2={hh - 3} strokeWidth={strokeWidth} />
          <path d={`M ${-hw + 3} ${-hh + 6} Q 0 ${hh * 0.85} ${hw - 3} ${-hh + 6}`} strokeWidth={1.3} strokeDasharray="3 2" />
          <path d={`M ${-hw + 3} ${hh - 6} Q 0 ${-hh * 0.85} ${hw - 3} ${hh - 6}`} strokeWidth={1.3} strokeDasharray="3 2" />
        </g>
      );

    case 'pv_cycle':
      return (
        <g stroke={stroke}>
          <polyline points={`${-hw + 8},${-hh + 4} ${-hw + 8},${hh - 8} ${hw - 4},${hh - 8}`} fill="none" strokeWidth={1.2} />
          <path
            d={`M ${-hw * 0.45} ${-hh * 0.48} Q ${hw * 0.1} ${-hh * 0.35} ${hw * 0.62} ${-hh * 0.1} L ${hw * 0.5} ${hh * 0.42} Q ${-hw * 0.08} ${hh * 0.28} ${-hw * 0.56} ${hh * 0.08} Z`}
            fill={fill}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
          <text x={-hw + 2} y={-hh + 11} fontSize={7.5} fontWeight={700} fill={stroke} stroke="none">P</text>
          <text x={hw - 8} y={hh - 1} fontSize={7.5} fontWeight={700} fill={stroke} stroke="none">V</text>
        </g>
      );

    case 'heat_engine':
      return (
        <g stroke={stroke}>
          <rect x={-hw + 4} y={-hh + 2} width={w - 8} height={18} rx={2} fill={fill} strokeWidth={strokeWidth} />
          <circle cx={0} cy={0} r={14} fill={fill} strokeWidth={strokeWidth} />
          <rect x={-hw + 4} y={hh - 20} width={w - 8} height={18} rx={2} fill={fill} strokeWidth={strokeWidth} />
          <line x1={0} y1={-hh + 20} x2={0} y2={-14} strokeWidth={1.4} />
          <line x1={0} y1={14} x2={0} y2={hh - 20} strokeWidth={1.4} />
          <line x1={14} y1={0} x2={hw - 2} y2={0} strokeWidth={1.4} />
          <text x={0} y={-hh + 11} fontSize={7.5} fontWeight={700} fill={stroke} stroke="none" textAnchor="middle" dominantBaseline="central">TH</text>
          <text x={0} y={0} fontSize={8} fontWeight={800} fill={stroke} stroke="none" textAnchor="middle" dominantBaseline="central">E</text>
          <text x={0} y={hh - 11} fontSize={7.5} fontWeight={700} fill={stroke} stroke="none" textAnchor="middle" dominantBaseline="central">TC</text>
        </g>
      );

    // --- Maths & Geometry ---
    case 'hyperbola':
      return (
        <g stroke={stroke} fill="none">
          <line x1={-hw + 4} y1={-hh + 4} x2={hw - 4} y2={hh - 4} strokeWidth={0.9} strokeDasharray="3 2.5" opacity={0.5} />
          <line x1={-hw + 4} y1={hh - 4} x2={hw - 4} y2={-hh + 4} strokeWidth={0.9} strokeDasharray="3 2.5" opacity={0.5} />
          <path d={`M ${-hw + 6} ${-hh + 12} Q ${-hw * 0.1} 0 ${-hw + 6} ${hh - 12}`} strokeWidth={strokeWidth} strokeLinecap="round" />
          <path d={`M ${hw - 6} ${-hh + 12} Q ${hw * 0.1} 0 ${hw - 6} ${hh - 12}`} strokeWidth={strokeWidth} strokeLinecap="round" />
        </g>
      );

    case 'rect_hyperbola':
      return (
        <g stroke={stroke} fill="none">
          <line x1={-hw + 4} y1={0} x2={hw - 4} y2={0} strokeWidth={0.9} opacity={0.5} />
          <line x1={0} y1={-hh + 4} x2={0} y2={hh - 4} strokeWidth={0.9} opacity={0.5} />
          <path d={`M ${8} ${-hh + 5} Q ${14} ${-14} ${hw - 5} ${-8}`} strokeWidth={strokeWidth} strokeLinecap="round" />
          <path d={`M ${-8} ${hh - 5} Q ${-14} ${14} ${-hw + 5} ${8}`} strokeWidth={strokeWidth} strokeLinecap="round" />
        </g>
      );

    case 'axes_3d':
      return (
        <g stroke={stroke} fill="none" strokeWidth={strokeWidth * 0.9} strokeLinecap="round">
          <line x1={0} y1={0} x2={0} y2={-hh + 6} />
          <line x1={0} y1={0} x2={hw - 6} y2={0} />
          <line x1={0} y1={0} x2={-hw * 0.62} y2={hh * 0.66} />
          <text x={5} y={-hh + 11} fontSize={8.5} fontStyle="italic" fontWeight={700} fill={stroke} stroke="none">z</text>
          <text x={hw - 8} y={-5} fontSize={8.5} fontStyle="italic" fontWeight={700} fill={stroke} stroke="none">y</text>
          <text x={-hw * 0.72} y={hh * 0.78} fontSize={8.5} fontStyle="italic" fontWeight={700} fill={stroke} stroke="none">x</text>
        </g>
      );

    case 'plane_3d':
      return (
        <g stroke={stroke}>
          <polygon points={`${-hw + 14},${-hh + 6} ${hw - 4},${-hh + 6} ${hw - 14},${hh - 6} ${-hw + 4},${hh - 6}`} fill={fill} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <line x1={0} y1={0} x2={0} y2={-hh - 4} strokeWidth={1.3} strokeLinecap="round" />
          <polyline points={`-3,${-hh + 1} 0,${-hh - 4} 3,${-hh + 1}`} fill="none" strokeWidth={1.1} />
        </g>
      );

    case 'sector_2d':
      return (
        <path
          d={`M ${-hw + 4} ${hh - 4} L ${hw - 4} ${hh - 4} A ${w - 8} ${h - 8} 0 0 0 ${-hw * 0.1} ${-hh + 4} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      );

    case 'parallelogram':
      return (
        <polygon
          points={`${-hw + 16},${-hh + 3} ${hw - 3},${-hh + 3} ${hw - 16},${hh - 3} ${-hw + 3},${hh - 3}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      );

    case 'trapezium':
      return (
        <polygon
          points={`${-hw * 0.56},${-hh + 3} ${hw * 0.56},${-hh + 3} ${hw - 3},${hh - 3} ${-hw + 3},${hh - 3}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      );

    case 'rhombus':
      return (
        <g stroke={stroke}>
          <polygon points={`0,${-hh + 3} ${hw - 3},0 0,${hh - 3} ${-hw + 3},0`} fill={fill} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={dash} />
          <line x1={0} y1={-hh + 3} x2={0} y2={hh - 3} strokeWidth={0.9} strokeDasharray="3 2.5" opacity={0.55} />
          <line x1={-hw + 3} y1={0} x2={hw - 3} y2={0} strokeWidth={0.9} strokeDasharray="3 2.5" opacity={0.55} />
        </g>
      );

    case 'venn_2':
      return (
        <g stroke={stroke}>
          <circle cx={-hw * 0.28} cy={0} r={Math.min(hw * 0.55, hh - 3)} fill={fill} strokeWidth={strokeWidth} />
          <circle cx={hw * 0.28} cy={0} r={Math.min(hw * 0.55, hh - 3)} fill={fill} strokeWidth={strokeWidth} />
        </g>
      );

    case 'venn_3': {
      const vr = Math.min(hw, hh) * 0.55;
      return (
        <g stroke={stroke}>
          <circle cx={-vr * 0.58} cy={vr * 0.36} r={vr} fill={fill} strokeWidth={strokeWidth} />
          <circle cx={vr * 0.58} cy={vr * 0.36} r={vr} fill={fill} strokeWidth={strokeWidth} />
          <circle cx={0} cy={-vr * 0.58} r={vr} fill={fill} strokeWidth={strokeWidth} />
        </g>
      );
    }

    case 'number_line':
      return (
        <g stroke={stroke} fill="none">
          <line x1={-hw + 2} y1={4} x2={hw - 2} y2={4} strokeWidth={1.2} />
          <path d={`M ${-hw + 6} ${hh - 4} Q ${-hw * 0.55} ${-hh + 2} ${-hw * 0.25} 4 T ${hw * 0.25} 4 T ${hw - 6} ${-hh + 6}`} strokeWidth={strokeWidth} strokeLinecap="round" />
          <circle cx={-hw * 0.25} cy={4} r={2} fill={stroke} stroke="none" />
          <circle cx={hw * 0.25} cy={4} r={2} fill={stroke} stroke="none" />
          <text x={-hw * 0.5} y={-hh + 10} fontSize={8} fontWeight={800} fill={stroke} stroke="none" textAnchor="middle">+</text>
          <text x={0} y={hh - 2} fontSize={9} fontWeight={800} fill={stroke} stroke="none" textAnchor="middle">−</text>
          <text x={hw * 0.55} y={-hh + 10} fontSize={8} fontWeight={800} fill={stroke} stroke="none" textAnchor="middle">+</text>
        </g>
      );

    case 'area_under_curve':
      return (
        <g stroke={stroke}>
          <path d={`M ${-hw * 0.45} ${hh - 8} L ${-hw * 0.45} ${hh * 0.08} Q ${0} ${-hh * 1.15} ${hw * 0.58} ${hh * 0.12} L ${hw * 0.58} ${hh - 8} Z`} fill={fill} stroke="none" />
          <polyline points={`${-hw + 6},${-hh + 4} ${-hw + 6},${hh - 8} ${hw - 4},${hh - 8}`} fill="none" strokeWidth={1.2} />
          <path d={`M ${-hw * 0.72} ${hh * 0.28} Q ${0} ${-hh * 1.25} ${hw - 8} ${hh * 0.26}`} fill="none" strokeWidth={strokeWidth} strokeLinecap="round" />
          <line x1={-hw * 0.45} y1={hh * 0.08} x2={-hw * 0.45} y2={hh - 8} strokeWidth={1.1} strokeDasharray="3 2" />
          <line x1={hw * 0.58} y1={hh * 0.12} x2={hw * 0.58} y2={hh - 8} strokeWidth={1.1} strokeDasharray="3 2" />
        </g>
      );

    // --- Chemistry ---
    case 'chair_cyclohexane':
      return (
        <polyline
          points={`${-hw + 4},${hh * 0.22} ${-hw * 0.36},${-hh + 4} ${hw * 0.28},${hh * 0.15} ${hw - 4},${-hh * 0.24} ${hw * 0.34},${hh - 4} ${-hw * 0.32},${-hh * 0.1} ${-hw + 4},${hh * 0.22}`}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      );

    case 'boat_cyclohexane':
      return (
        <polyline
          points={`${-hw + 4},${-hh + 6} ${-hw * 0.46},${hh - 5} ${hw * 0.46},${hh - 5} ${hw - 4},${-hh + 6} ${hw * 0.28},${hh * 0.15} ${-hw * 0.28},${hh * 0.15} ${-hw + 4},${-hh + 6}`}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      );

    case 'newman_proj': {
      const nr = r * 0.62;
      return (
        <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round">
          <circle cx={0} cy={0} r={nr} fill="none" />
          <line x1={0} y1={0} x2={0} y2={-r + 2} />
          <line x1={0} y1={0} x2={-r * 0.82} y2={r * 0.48} />
          <line x1={0} y1={0} x2={r * 0.82} y2={r * 0.48} />
          <line x1={0} y1={nr} x2={0} y2={r - 1} />
          <line x1={nr * 0.86} y1={-nr * 0.5} x2={r * 0.86} y2={-r * 0.5} />
          <line x1={-nr * 0.86} y1={-nr * 0.5} x2={-r * 0.86} y2={-r * 0.5} />
        </g>
      );
    }

    case 'fischer_cross':
      return (
        <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round">
          <line x1={0} y1={-hh + 4} x2={0} y2={hh - 4} />
          <line x1={-hw + 4} y1={0} x2={hw - 4} y2={0} />
          <circle cx={0} cy={0} r={2} fill={stroke} stroke="none" />
        </g>
      );

    case 'tetrahedral_chem':
      return (
        <g stroke={stroke} strokeLinecap="round">
          <line x1={0} y1={0} x2={0} y2={-hh + 4} strokeWidth={strokeWidth} />
          <line x1={0} y1={0} x2={-hw * 0.82} y2={hh * 0.46} strokeWidth={strokeWidth} />
          <polygon points={`0,0 ${hw * 0.72},${hh * 0.62} ${hw * 0.5},${hh * 0.8}`} fill={stroke} stroke="none" />
          <line x1={0} y1={0} x2={hw * 0.68} y2={hh * 0.14} strokeWidth={strokeWidth * 0.9} strokeDasharray="2.5 2.5" />
          <circle cx={0} cy={0} r={2.2} fill={stroke} stroke="none" />
        </g>
      );

    case 'trig_bipyramid':
      return (
        <g stroke={stroke} strokeLinecap="round">
          <line x1={0} y1={0} x2={0} y2={-hh + 4} strokeWidth={strokeWidth} />
          <line x1={0} y1={0} x2={0} y2={hh - 4} strokeWidth={strokeWidth} />
          <line x1={0} y1={0} x2={-hw + 6} y2={0} strokeWidth={strokeWidth} />
          <polygon points={`0,0 ${hw - 6},${-hh * 0.18} ${hw - 6},${-hh * 0.02}`} fill={stroke} stroke="none" />
          <line x1={0} y1={0} x2={hw * 0.68} y2={hh * 0.34} strokeWidth={strokeWidth * 0.9} strokeDasharray="2.5 2.5" />
          <circle cx={0} cy={0} r={2.4} fill={stroke} stroke="none" />
        </g>
      );

    case 'octahedral_chem':
      return (
        <g stroke={stroke} strokeLinecap="round">
          <line x1={0} y1={0} x2={0} y2={-hh + 4} strokeWidth={strokeWidth} />
          <line x1={0} y1={0} x2={0} y2={hh - 4} strokeWidth={strokeWidth} />
          <line x1={0} y1={0} x2={-hw + 6} y2={hh * 0.28} strokeWidth={strokeWidth} />
          <line x1={0} y1={0} x2={hw - 6} y2={hh * 0.28} strokeWidth={strokeWidth} />
          <line x1={0} y1={0} x2={-hw * 0.68} y2={-hh * 0.26} strokeWidth={strokeWidth * 0.9} strokeDasharray="2.5 2.5" />
          <line x1={0} y1={0} x2={hw * 0.68} y2={-hh * 0.26} strokeWidth={strokeWidth * 0.9} strokeDasharray="2.5 2.5" />
          <circle cx={0} cy={0} r={2.6} fill={stroke} stroke="none" />
        </g>
      );

    case 'orbital_d':
      return (
        <g stroke={stroke} strokeWidth={strokeWidth}>
          <ellipse cx={-r * 0.42} cy={-r * 0.42} rx={r * 0.46} ry={r * 0.26} transform={`rotate(45 ${-r * 0.42} ${-r * 0.42})`} fill={fill} />
          <ellipse cx={r * 0.42} cy={r * 0.42} rx={r * 0.46} ry={r * 0.26} transform={`rotate(45 ${r * 0.42} ${r * 0.42})`} fill={fill} />
          <ellipse cx={r * 0.42} cy={-r * 0.42} rx={r * 0.46} ry={r * 0.26} transform={`rotate(-45 ${r * 0.42} ${-r * 0.42})`} fill="none" />
          <ellipse cx={-r * 0.42} cy={r * 0.42} rx={r * 0.46} ry={r * 0.26} transform={`rotate(-45 ${-r * 0.42} ${r * 0.42})`} fill="none" />
        </g>
      );

    case 'unit_cell_bcc': {
      const s = Math.min(w, h) * 0.6;
      const dx = s * 0.34;
      const dy = s * 0.26;
      const x0 = -s / 2 - dx / 2;
      const y0 = -s / 2 + dy / 2;
      const corners: Array<[number, number]> = [
        [x0, y0], [x0 + s, y0], [x0, y0 + s], [x0 + s, y0 + s],
        [x0 + dx, y0 - dy], [x0 + s + dx, y0 - dy], [x0 + dx, y0 + s - dy], [x0 + s + dx, y0 + s - dy],
      ];
      return (
        <g stroke={stroke}>
          <rect x={x0} y={y0} width={s} height={s} fill="none" strokeWidth={strokeWidth * 0.85} />
          <rect x={x0 + dx} y={y0 - dy} width={s} height={s} fill="none" strokeWidth={strokeWidth * 0.65} strokeDasharray="2.5 2.5" opacity={0.65} />
          <line x1={x0} y1={y0} x2={x0 + dx} y2={y0 - dy} strokeWidth={strokeWidth * 0.8} />
          <line x1={x0 + s} y1={y0} x2={x0 + s + dx} y2={y0 - dy} strokeWidth={strokeWidth * 0.8} />
          <line x1={x0 + s} y1={y0 + s} x2={x0 + s + dx} y2={y0 + s - dy} strokeWidth={strokeWidth * 0.8} />
          <line x1={x0} y1={y0 + s} x2={x0 + dx} y2={y0 + s - dy} strokeWidth={strokeWidth * 0.6} strokeDasharray="2.5 2.5" opacity={0.6} />
          {corners.map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r={3.2} fill={stroke} stroke="none" />
          ))}
          <circle cx={0} cy={0} r={4.8} fill={fill} strokeWidth={strokeWidth} />
          <circle cx={0} cy={0} r={2} fill={stroke} stroke="none" />
        </g>
      );
    }

    case 'galvanic_cell':
      return (
        <g stroke={stroke}>
          <rect x={-hw + 4} y={0} width={w * 0.34} height={hh - 4} fill={fill} stroke="none" />
          <rect x={hw - 4 - w * 0.34} y={0} width={w * 0.34} height={hh - 4} fill={fill} stroke="none" />
          <polyline points={`${-hw + 4},${-hh * 0.3} ${-hw + 4},${hh - 4} ${-hw + 4 + w * 0.34},${hh - 4} ${-hw + 4 + w * 0.34},${-hh * 0.3}`} fill="none" strokeWidth={strokeWidth} />
          <polyline points={`${hw - 4 - w * 0.34},${-hh * 0.3} ${hw - 4 - w * 0.34},${hh - 4} ${hw - 4},${hh - 4} ${hw - 4},${-hh * 0.3}`} fill="none" strokeWidth={strokeWidth} />
          {/* Electrodes */}
          <rect x={-hw + 12} y={-hh * 0.42} width={6} height={hh * 1.15} fill="none" strokeWidth={strokeWidth} />
          <rect x={hw - 18} y={-hh * 0.42} width={6} height={hh * 1.15} fill="none" strokeWidth={strokeWidth} />
          {/* Salt bridge */}
          <path d={`M ${-hw * 0.38} ${hh * 0.25} L ${-hw * 0.38} ${-hh * 0.48} L ${hw * 0.38} ${-hh * 0.48} L ${hw * 0.38} ${hh * 0.25}`} fill="none" strokeWidth={4.5} opacity={0.45} />
          <path d={`M ${-hw * 0.38} ${hh * 0.25} L ${-hw * 0.38} ${-hh * 0.48} L ${hw * 0.38} ${-hh * 0.48} L ${hw * 0.38} ${hh * 0.25}`} fill="none" strokeWidth={1.1} />
          {/* External wire */}
          <polyline points={`${-hw + 15},${-hh * 0.42} ${-hw + 15},${-hh + 4} ${hw - 15},${-hh + 4} ${hw - 15},${-hh * 0.42}`} fill="none" strokeWidth={1.2} />
        </g>
      );

    // --- Basics ---
    case 'diamond':
      return (
        <polygon
          points={`0,${-hh + 2} ${hw - 2},0 0,${hh - 2} ${-hw + 2},0`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      );

    case 'pentagon': {
      const pts: string[] = [];
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
        pts.push(`${(Math.cos(a) * (r - 2)).toFixed(1)},${(Math.sin(a) * (r - 2)).toFixed(1)}`);
      }
      return <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={dash} />;
    }

    case 'hexagon': {
      const pts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        pts.push(`${(Math.cos(a) * (r - 2)).toFixed(1)},${(Math.sin(a) * (r - 2)).toFixed(1)}`);
      }
      return <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={dash} />;
    }

    default:
      return null;
  }
}

export function StampThumbnail({
  stampKey,
  color,
  fill,
  isDark,
}: {
  stampKey: StampKey;
  color: DiagramColor;
  fill: DiagramFill;
  isDark: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const stroke = resolveDiagramStroke(color, isDark);
  const hatchId = `th_${uid}`;
  const resolvedFill =
    fill === 'none'
      ? 'none'
      : fill === 'hatch'
        ? `url(#${hatchId})`
        : resolveDiagramTint(color, isDark);

  return (
    <svg viewBox="0 0 64 44" className="w-full h-10 overflow-visible" aria-hidden="true">
      <defs>
        <pattern id={hatchId} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={6} stroke={stroke} strokeWidth={1.2} opacity={0.42} />
        </pattern>
      </defs>
      <g transform="translate(32, 22)">
        <StampGlyph stampKey={stampKey} w={44} h={30} stroke={stroke} fill={resolvedFill} strokeWidth={1.7} isDark={isDark} />
      </g>
    </svg>
  );
}

interface DiagramSvgProps {
  elements: DiagramElement[];
  width?: number;
  height?: number;
  isDark?: boolean;
  className?: string;
  selectedId?: string | null;
  interactive?: boolean;
  standalone?: boolean;
  onElementPointerDown?: (el: DiagramElement, e: React.PointerEvent<SVGGElement>) => void;
}

export function DiagramSvg({
  elements,
  width = DIAGRAM_WIDTH,
  height = DIAGRAM_HEIGHT,
  isDark = false,
  className = '',
  selectedId = null,
  interactive = false,
  standalone = true,
  onElementPointerDown,
}: DiagramSvgProps) {
  const uid = useId().replace(/:/g, '');

  const getHatchId = (color: DiagramColor) => `dh_${uid}_${color}`;
  const getArrowId = (color: DiagramColor) => `da_${uid}_${color}`;

  const renderElement = (el: DiagramElement) => {
    if (el.t === 'e') return null;
    const stroke = resolveDiagramStroke(el.c, isDark);
    const isSelected = interactive && selectedId === el.id;

    if (el.t === 's') {
      const stampEl = el as StampElement;
      const resolvedFill =
        stampEl.f === 'none'
          ? 'none'
          : stampEl.f === 'hatch'
            ? `url(#${getHatchId(stampEl.c)})`
            : resolveDiagramTint(stampEl.c, isDark);
      const dash = stampEl.d === 1 ? '4 3' : stampEl.d === 2 ? '1.4 3.4' : undefined;

      let glyph: React.ReactNode = (
        <StampGlyph
          stampKey={stampEl.k}
          w={stampEl.w}
          h={stampEl.h}
          stroke={stroke}
          fill={resolvedFill}
          strokeWidth={isSelected ? 2.1 : 1.8}
          dash={dash}
          isDark={isDark}
        />
      );
      if (stampEl.er && stampEl.er.length > 0) {
        glyph = <g mask={`url(#dsm_${uid}_${stampEl.id})`}>{glyph}</g>;
      }
      if (stampEl.cp && stampEl.cp.length > 0) {
        for (let ci = 0; ci < stampEl.cp.length; ci++) {
          glyph = (
            <g clipPath={`url(#dsc_${uid}_${stampEl.id}_${ci})`}>{glyph}</g>
          );
        }
      }

      return (
        <g
          key={stampEl.id}
          transform={`translate(${stampEl.x}, ${stampEl.y}) rotate(${stampEl.r || 0})`}
          onPointerDown={onElementPointerDown ? (e) => onElementPointerDown(stampEl, e) : undefined}
          className={interactive ? 'cursor-move' : undefined}
        >
          {/* Expanded transparent hit area for reliable touch selection */}
          {interactive && (
            <rect
              x={-stampEl.w / 2 - 4}
              y={-stampEl.h / 2 - 4}
              width={stampEl.w + 8}
              height={stampEl.h + 8}
              fill="transparent"
            />
          )}
          {glyph}
        </g>
      );
    }

    if (el.t === 'l') {
      const dash = el.d === 1 ? '4 3' : el.d === 2 ? '0.1 4.4' : undefined;
      const markerEnd = el.a === 1 || el.a === 2 ? `url(#${getArrowId(el.c)})` : undefined;
      const markerStart = el.a === 2 ? `url(#${getArrowId(el.c)})` : undefined;
      return (
        <g
          key={el.id}
          onPointerDown={onElementPointerDown ? (e) => onElementPointerDown(el, e) : undefined}
          className={interactive ? 'cursor-move' : undefined}
        >
          {interactive && (
            <line
              x1={el.x1}
              y1={el.y1}
              x2={el.x2}
              y2={el.y2}
              stroke="transparent"
              strokeWidth={18}
              strokeLinecap="round"
            />
          )}
          <line
            x1={el.x1}
            y1={el.y1}
            x2={el.x2}
            y2={el.y2}
            stroke={stroke}
            strokeWidth={isSelected ? 2.3 : 1.8}
            strokeDasharray={dash}
            strokeLinecap="round"
            markerStart={markerStart}
            markerEnd={markerEnd}
          />
        </g>
      );
    }

    if (el.t === 'p') {
      const pts: string[] = [];
      for (let i = 0; i + 1 < el.p.length; i += 2) {
        pts.push(`${el.p[i]},${el.p[i + 1]}`);
      }
      const dash = el.d === 1 ? '4 3' : el.d === 2 ? '0.1 4.4' : undefined;
      return (
        <g
          key={el.id}
          onPointerDown={onElementPointerDown ? (e) => onElementPointerDown(el, e) : undefined}
          className={interactive ? 'cursor-move' : undefined}
        >
          {interactive && (
            <polyline
              points={pts.join(' ')}
              fill="none"
              stroke="transparent"
              strokeWidth={18}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          <polyline
            points={pts.join(' ')}
            fill="none"
            stroke={stroke}
            strokeWidth={isSelected ? 2.3 : 1.8}
            strokeDasharray={dash}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    }

    // Text label element (supports raw LaTeX or $...$ via KaTeX)
    const useLatex = isLatexDiagramLabel(el.s);
    if (useLatex) {
      const boxW = Math.max(220, el.s.length * el.sz * 0.9);
      const boxH = Math.max(52, el.sz * 4.4);
      const hitW = Math.max(48, Math.min(180, el.s.length * el.sz * 0.45));
      const hitH = Math.max(30, el.sz * 2.5);
      return (
        <g
          key={el.id}
          transform={`translate(${el.x}, ${el.y})`}
          onPointerDown={onElementPointerDown ? (e) => onElementPointerDown(el, e) : undefined}
          className={interactive ? 'cursor-move' : undefined}
        >
          {interactive && (
            <rect
              x={-hitW / 2}
              y={-hitH / 2}
              width={hitW}
              height={hitH}
              rx={4}
              fill={isSelected ? (isDark ? 'rgba(165,180,252,0.14)' : 'rgba(79,70,229,0.1)') : 'transparent'}
              stroke={isSelected ? (isDark ? '#a5b4fc' : '#4f46e5') : 'none'}
              strokeWidth={1}
              strokeDasharray="3 2"
            />
          )}
          <foreignObject
            x={-boxW / 2}
            y={-boxH / 2}
            width={boxW}
            height={boxH}
            style={{ overflow: 'visible', pointerEvents: 'none' }}
          >
            <DiagramLatexSpan text={el.s} color={stroke} fontSize={el.sz} />
          </foreignObject>
        </g>
      );
    }

    return (
      <g
        key={el.id}
        transform={`translate(${el.x}, ${el.y})`}
        onPointerDown={onElementPointerDown ? (e) => onElementPointerDown(el, e) : undefined}
        className={interactive ? 'cursor-move' : undefined}
      >
        {interactive && (
          <rect
            x={-Math.max(18, el.s.length * el.sz * 0.36)}
            y={-el.sz * 0.9}
            width={Math.max(36, el.s.length * el.sz * 0.72)}
            height={el.sz * 1.4}
            rx={4}
            fill="transparent"
          />
        )}
        <text
          x={0}
          y={0}
          fill={stroke}
          fontSize={el.sz}
          fontWeight={700}
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily="ui-serif, Georgia, Cambria, 'Times New Roman', serif"
          fontStyle={el.s.length <= 2 && /^[a-zA-Z]$/.test(el.s) ? 'italic' : 'normal'}
          className="select-none"
        >
          {el.s}
        </text>
      </g>
    );
  };

  // Build ordered layers so each eraser stroke only cuts out elements drawn BEFORE it.
  // That allows erasing one edge of a cube and then drawing a dotted line over the gap!
  const layerMasks: Array<{ id: string; erasers: EraseElement[] }> = [];
  const layerRuns: DiagramElement[][] = [[]];
  for (const el of elements) {
    if (el.t === 'e') {
      const currentMask = layerMasks[layerMasks.length - 1];
      if (layerRuns[layerRuns.length - 1].length === 0 && currentMask) {
        currentMask.erasers.push(el);
      } else {
        layerMasks.push({ id: `dm_${uid}_${layerMasks.length}`, erasers: [el] });
        layerRuns.push([]);
      }
    } else {
      layerRuns[layerRuns.length - 1].push(el);
    }
  }

  let content: React.ReactNode = layerRuns[0].map(renderElement);
  for (let i = 0; i < layerMasks.length; i++) {
    const maskId = layerMasks[i].id;
    const nextRun = layerRuns[i + 1] || [];
    content = (
      <>
        <g mask={`url(#${maskId})`}>{content}</g>
        {nextRun.map(renderElement)}
      </>
    );
  }

  const inner = (
    <>
      <defs>
        {DIAGRAM_COLORS.map((def) => {
          const stroke = isDark ? def.dark : def.light;
          return (
            <g key={def.id}>
              <pattern
                id={getHatchId(def.id)}
                width={7}
                height={7}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line x1={0} y1={0} x2={0} y2={7} stroke={stroke} strokeWidth={1.3} opacity={0.36} />
              </pattern>
              <marker
                id={getArrowId(def.id)}
                markerWidth={8}
                markerHeight={8}
                refX={6.5}
                refY={4}
                orient="auto-start-reverse"
                markerUnits="strokeWidth"
              >
                <path d="M 0 1 L 7 4 L 0 7 Z" fill={stroke} />
              </marker>
            </g>
          );
        })}

        {/* Local-space clip paths & eraser masks welded to each cut stamp */}
        {elements.map((el) => {
          if (el.t !== 's') return null;
          const halfExtent = Math.max(el.w, el.h) + 24;
          return (
            <g key={`sd_${el.id}`}>
              {el.cp?.map((clip, ci) => {
                const poly = clipBoxByHalfPlane(halfExtent, clip);
                if (poly.length < 3) return null;
                return (
                  <clipPath key={`c_${ci}`} id={`dsc_${uid}_${el.id}_${ci}`}>
                    <polygon points={poly.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ')} />
                  </clipPath>
                );
              })}
              {el.er?.map((cut, ei) => {
                if (!cut.sh) return null;
                const [cx, cy, hw, hh, deg] = cut.sh;
                return (
                  <mask
                    key={`esh_${ei}`}
                    id={`dssh_${uid}_${el.id}_${ei}`}
                    maskUnits="userSpaceOnUse"
                    x={-halfExtent}
                    y={-halfExtent}
                    width={halfExtent * 2}
                    height={halfExtent * 2}
                  >
                    <rect x={-halfExtent} y={-halfExtent} width={halfExtent * 2} height={halfExtent * 2} fill="#ffffff" />
                    <g transform={`translate(${cx}, ${cy}) rotate(${deg})`}>
                      <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={2.5} fill="#000000" />
                    </g>
                  </mask>
                );
              })}
              {el.er && el.er.length > 0 && (
                <mask
                  id={`dsm_${uid}_${el.id}`}
                  maskUnits="userSpaceOnUse"
                  x={-halfExtent}
                  y={-halfExtent}
                  width={halfExtent * 2}
                  height={halfExtent * 2}
                >
                  <rect x={-halfExtent} y={-halfExtent} width={halfExtent * 2} height={halfExtent * 2} fill="#ffffff" />
                  {el.er.map((cut, ei) => {
                    const pts: string[] = [];
                    for (let i = 0; i + 1 < cut.p.length; i += 2) {
                      pts.push(`${cut.p[i]},${cut.p[i + 1]}`);
                    }
                    const poly = (
                      <polyline
                        key={ei}
                        points={pts.join(' ')}
                        fill="none"
                        stroke="#000000"
                        strokeWidth={cut.sz}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                    if (cut.sh) {
                      return (
                        <g key={ei} mask={`url(#dssh_${uid}_${el.id}_${ei})`}>
                          {poly}
                        </g>
                      );
                    }
                    return poly;
                  })}
                </mask>
              )}
            </g>
          );
        })}

        {layerMasks.map((mask) =>
          mask.erasers.map((er) => {
            if (!er.sh) return null;
            const [cx, cy, hw, hh, deg] = er.sh;
            const shieldId = `dsh_${uid}_${er.id}`;
            return (
              <mask
                key={shieldId}
                id={shieldId}
                maskUnits="userSpaceOnUse"
                x={-20}
                y={-20}
                width={width + 40}
                height={height + 40}
              >
                <rect x={-20} y={-20} width={width + 40} height={height + 40} fill="#ffffff" />
                <g transform={`translate(${cx}, ${cy}) rotate(${deg})`}>
                  <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={2.5} fill="#000000" />
                </g>
              </mask>
            );
          }),
        )}

        {layerMasks.map((mask) => (
          <mask
            key={mask.id}
            id={mask.id}
            maskUnits="userSpaceOnUse"
            x={-20}
            y={-20}
            width={width + 40}
            height={height + 40}
          >
            <rect x={-20} y={-20} width={width + 40} height={height + 40} fill="#ffffff" />
            {mask.erasers.map((er) => {
              const pts: string[] = [];
              for (let i = 0; i + 1 < er.p.length; i += 2) {
                pts.push(`${er.p[i]},${er.p[i + 1]}`);
              }
              const poly = (
                <polyline
                  key={er.id}
                  points={pts.join(' ')}
                  fill="none"
                  stroke="#000000"
                  strokeWidth={er.sz}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
              if (er.sh) {
                const shieldId = `dsh_${uid}_${er.id}`;
                return (
                  <g key={er.id} mask={`url(#${shieldId})`}>
                    {poly}
                  </g>
                );
              }
              return poly;
            })}
          </mask>
        ))}
      </defs>

      {content}
    </>
  );

  if (!standalone) {
    return <g>{inner}</g>;
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      role="img"
      aria-label="Concept vector diagram"
    >
      {inner}
    </svg>
  );
}
