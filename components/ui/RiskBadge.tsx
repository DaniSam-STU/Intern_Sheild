import { RiskLevel } from '@/types';

const CONFIG: Record<RiskLevel, { label: string; icon: string }> = {
  safe:       { label: 'Safe',       icon: '✓' },
  low_risk:   { label: 'Low Risk',   icon: '⚠' },
  suspicious: { label: 'Suspicious', icon: '⚠' },
  high_risk:  { label: 'High Risk',  icon: '✕' },
};

export default function RiskBadge({
  level,
  small = false,
}: {
  level: RiskLevel;
  small?: boolean;
}) {
  const { label, icon } = CONFIG[level];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-semibold badge-${level} ${
        small ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'
      }`}
    >
      <span>{icon}</span>
      {label}
    </span>
  );
}
