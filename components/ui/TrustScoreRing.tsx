'use client';

interface TrustScoreRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

const SCORE_COLORS: Record<string, string> = {
  safe: '#2DC653',
  low_risk: '#F4A261',
  suspicious: '#F97316',
  high_risk: '#E63946',
};

function getRiskLevel(score: number) {
  if (score >= 80) return 'safe';
  if (score >= 60) return 'low_risk';
  if (score >= 40) return 'suspicious';
  return 'high_risk';
}

function getRiskLabel(score: number) {
  if (score >= 80) return 'Safe';
  if (score >= 60) return 'Low Risk';
  if (score >= 40) return 'Suspicious';
  return 'High Risk';
}

export default function TrustScoreRing({
  score,
  size = 160,
  strokeWidth = 12,
  label,
}: TrustScoreRingProps) {
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const risk = getRiskLevel(score);
  const color = SCORE_COLORS[risk];
  const cx = size / 2;
  const cy = size / 2;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="trust-ring -rotate-90"
          style={{ '--offset': offset } as React.CSSProperties}
        >
          {/* Track */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={strokeWidth}
          />
          {/* Progress */}
          <circle
            className="progress"
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center rotate-0">
          <span className="text-3xl font-bold" style={{ color }}>
            {score}
          </span>
          <span className="text-xs text-slate-500 font-medium">/ 100</span>
        </div>
      </div>
      <div
        className="px-3 py-1 rounded-full text-sm font-semibold"
        style={{ background: color + '20', color }}
      >
        {label ?? getRiskLabel(score)}
      </div>
    </div>
  );
}
