import { HiQuestionMarkCircle } from 'react-icons/hi'

const VERDICT_CONFIG = {
  safe: {
    label: 'Low Risk',
    flagsHeading: 'No indicators found',
    scoreClass: 'text-safe',
    glassClass: 'glass-safe',
  },
  suspicious: {
    label: 'Elevated Risk',
    flagsHeading: 'Indicators detected',
    scoreClass: 'text-warn',
    glassClass: 'glass-warn',
  },
  likely_scam: {
    label: 'High Risk',
    flagsHeading: 'Multiple indicators detected',
    scoreClass: 'text-danger',
    glassClass: 'glass-danger',
  },
  scam: {
    label: 'Critical Risk',
    flagsHeading: 'Significant amount of indicators detected',
    scoreClass: 'text-scam',
    glassClass: 'glass-scam',
  },
  inconclusive: {
    label: 'Inconclusive',
    flagsHeading: '',
    scoreClass: 'text-ink-2',
    glassClass: '',
  },
}

const SEVERITY_BADGE = {
  critical: 'bg-[rgba(239,68,68,0.2)] text-scam border border-[rgba(239,68,68,0.15)]',
  high: 'bg-[rgba(249,115,22,0.12)] text-danger border border-[rgba(249,115,22,0.1)]',
  medium: 'bg-[rgba(251,191,36,0.08)] text-warn border border-[rgba(251,191,36,0.08)]',
  low: 'bg-[rgba(228,232,237,0.04)] text-ink-3 border border-[rgba(228,232,237,0.04)]',
}

const SEVERITY_LABELS = {
  critical: 'crit',
  high: 'high',
  medium: 'med',
  low: 'low',
}

function formatDate(dateString) {
  try {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return dateString
  }
}

function ScanResult({ result }) {
  if (!result) return null

  const { trustScore, verdict, flags, metadata } = result
  const config = VERDICT_CONFIG[verdict] || VERDICT_CONFIG.inconclusive

  // Inconclusive state
  if (verdict === 'inconclusive') {
    return (
      <div className="glass w-full p-6 mt-6 text-center animate-fade-in">
        <div className="relative z-10">
          <HiQuestionMarkCircle className="mx-auto text-ink-2 w-12 h-12 mb-3" />
          <h3 className="text-lg font-display font-semibold text-ink">Analysis Inconclusive</h3>
          <p className="text-ink-2 text-sm mt-2">
            {metadata?.error || 'Insufficient content for analysis. Paste the full job posting text for best results.'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className={`glass ${config.glassClass} w-full p-6 mt-6 animate-fade-in`}>
      <div className="relative z-10">
        {/* Score + verdict */}
        <div className="flex items-baseline gap-4 mb-5">
          <span className={`font-display font-extrabold text-[48px] leading-none ${config.scoreClass}`}>
            {trustScore}
          </span>
          <span className={`font-mono text-[12px] font-medium tracking-[1px] uppercase ${config.scoreClass}`}>
            {config.label}
          </span>
        </div>

        {/* Flags */}
        {flags && flags.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-ink mb-1">{config.flagsHeading}</h3>
            {flags.map((flag, i) => {
              const badgeClass = SEVERITY_BADGE[flag.severity] || SEVERITY_BADGE.medium
              const label = SEVERITY_LABELS[flag.severity] || flag.severity
              return (
                <div key={`${flag.rule}-${i}`} className="flex items-start gap-2.5">
                  <span className={`font-mono text-[10px] font-medium tracking-[0.5px] uppercase px-1.5 py-0.5 rounded-[3px] whitespace-nowrap mt-[3px] ${badgeClass}`}>
                    {label}
                  </span>
                  <div className="min-w-0">
                    <span className="text-[13px] leading-snug text-ink-2">{flag.description}</span>
                    {flag.evidence && (
                      <p className="text-[11px] text-ink-3 mt-0.5 truncate">&ldquo;{flag.evidence}&rdquo;</p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div>
            <h3 className="text-sm font-medium text-ink">{config.flagsHeading}</h3>
          </div>
        )}

        {/* Metadata */}
        {metadata && (
          <p className="text-center text-[11px] text-ink-3 font-mono mt-5">
            Scanned {formatDate(metadata.analyzedAt)}
            {metadata.rulesChecked != null && ` \u00B7 ${metadata.rulesChecked} rules`}
            {metadata.flagsFound != null && ` \u00B7 ${metadata.flagsFound} indicators`}
          </p>
        )}

        <p className="text-center text-[11px] text-ink-3 leading-relaxed mt-3">
          Automated analysis — not a substitute for personal judgment.
        </p>
      </div>
    </div>
  )
}

export default ScanResult
