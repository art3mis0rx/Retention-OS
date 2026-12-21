import { useEffect, useId, useRef } from 'react';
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
import { parseMathText } from '../utils/math';

export function DiagramLatexSpan({
  text,
  color,
  fontSize,
}: {
  text: string;
  color: string;
  fontSize: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    container.textContent = '';

    const hasDelims = /\$|\\\(|\\\[|<math\b/.test(text);
    const segments = hasDelims
      ? parseMathText(text, false)
      : [{ type: 'latex' as const, value: text.trim(), display: false }];

    for (const seg of segments) {
      if (seg.type === 'text') {
        const span = document.createElement('span');
        span.textContent = seg.value;
        container.appendChild(span);
      } else if (seg.type === 'latex') {
        const span = document.createElement('span');
        try {
          katex.render(seg.value, span, {
            displayMode: false,
            output: 'html',
            throwOnError: false,
            strict: 'ignore',
            trust: false,
          });
        } catch {
          span.textContent = seg.value;
        }
        container.appendChild(span);
      } else {
        const span = document.createElement('span');
        span.textContent = seg.value;
        container.appendChild(span);
      }
    }
  }, [text]);

  return (
    <div
      ref={ref}
      className="w-full h-full flex items-center justify-center whitespace-nowrap select-none pointer-events-none overflow-visible font-semibold"
      style={{
        color,
        fontSize: `${fontSize}px`,
        lineHeight: 1.15,
      }}
    />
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
        <StampGlyph stampKey={stampKey} w={44} h={30} stroke={stroke} fill={resolvedFill} strokeWidth={1.7} />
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
