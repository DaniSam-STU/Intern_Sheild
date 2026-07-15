function getColor(score: number) {
  if (score >= 80) return '#2DC653';
  if (score >= 60) return '#F4A261';
  if (score >= 40) return '#F97316';
  return '#E63946';
}

export default function ScoreBar({ score }: { score: number }) {
  const color = getColor(score);
  return (
    <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-700 ease-out"
        style={{ width: `${score}%`, background: color }}
      />
    </div>
  );
}
