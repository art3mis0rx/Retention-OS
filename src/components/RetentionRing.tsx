import { retentionColor } from '../utils/scheduler';

interface RetentionRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  isDark?: boolean;
}

export function RetentionRing({
  percent,
  size = 112,
  strokeWidth = 10,
  isDark = false,
}: RetentionRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const half = size / 2;
  const strokeDasharray = `${(circumference * clamped) / 100} ${circumference}`;
  const strokeColor = retentionColor(clamped, isDark);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0"
      aria-label={`Brain retention ${clamped} percent`}
    >
      <circle
        cx={half}
        cy={half}
        r={radius}
        fill="none"
        stroke={isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.10)'}
        strokeWidth={strokeWidth}
      />
      <circle
        cx={half}
        cy={half}
        r={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={strokeDasharray}
        transform={`rotate(-90 ${half} ${half})`}
        className="transition-[stroke-dasharray] duration-300 ease-out"
      />
      <text
        x={half}
        y={half + size / 14}
        textAnchor="middle"
        fill={isDark ? '#f8fafc' : '#0f172a'}
        fontSize={size / 4.2}
        fontWeight={800}
        className="tabular-nums font-sans"
      >
        {clamped}%
      </text>
    </svg>
  );
}
