export default function HeroSection() {
  const stats = [
    { value: '50K+', label: 'Students Protected' },
    { value: '12K+', label: 'Scams Detected' },
    { value: '98%', label: 'Detection Accuracy' },
    { value: '< 30s', label: 'Scan Time' },
  ];

  return (
    <section className="bg-[#0D1B2A] text-white py-16 px-4">
      <div className="max-w-4xl mx-auto text-center">
        {/* Badge */}
        <div className="inline-flex items-center gap-2 bg-[#00C9A7]/15 border border-[#00C9A7]/30 rounded-full px-4 py-1.5 mb-6">
          <span className="w-2 h-2 rounded-full bg-[#00C9A7] animate-pulse" />
          <span className="text-[#00C9A7] text-sm font-medium">
            Free Internship Scam Detector
          </span>
        </div>

        <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4 leading-tight">
          Protect Yourself from{' '}
          <span className="text-[#00C9A7]">Fake Internships</span>
        </h1>
        <p className="text-white/60 text-lg max-w-2xl mx-auto mb-10">
          InternShield analyzes company websites, domains, SSL certificates, and
          offer letters to generate a trust score — before you share your details or
          pay any fees.
        </p>

        {/* Feature pills */}
        <div className="flex flex-wrap justify-center gap-2 mb-12">
          {[
            '🌐 Website Analysis',
            '📅 Domain Age Check',
            '🔒 SSL Verification',
            '📧 Contact Authenticity',
            '🔍 Scam Keywords',
            '📄 Offer Letter Scan',
          ].map((f) => (
            <span
              key={f}
              className="bg-white/8 border border-white/10 rounded-full px-3 py-1 text-xs text-white/70 font-medium"
            >
              {f}
            </span>
          ))}
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-2xl mx-auto">
          {stats.map(({ value, label }) => (
            <div
              key={label}
              className="bg-white/5 rounded-xl border border-white/8 p-4"
            >
              <div className="text-2xl font-bold text-[#00C9A7]">{value}</div>
              <div className="text-white/50 text-xs mt-0.5">{label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
