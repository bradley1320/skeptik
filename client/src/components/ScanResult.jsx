import { HiQuestionMarkCircle } from 'react-icons/hi'

// The scanner matches known scam patterns. Matching nothing is not evidence a posting is real,
// so the "safe" state deliberately reports what we did rather than clearing the posting.
const BLIND_SPOT_NOTE =
  'Skeptik cannot detect postings that impersonate real companies. Verify the posting exists on the employer’s own careers site.'

const VERDICT_CONFIG = {
  safe: {
    label: 'No red flags matched',
    flagsHeading: 'No known scam patterns matched — this does not mean the posting is legitimate.',
    scoreClass: 'text-ink',
    glassClass: '',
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
  // Stored scans come back as the uppercase Prisma enum; fresh ones are lowercase.
  const verdictKey = String(verdict || '').toLowerCase()
  const config = VERDICT_CONFIG[verdictKey] || VERDICT_CONFIG.inconclusive

  // Inconclusive state
  if (verdictKey === 'inconclusive') {
    return (
      <div className="glass w-full p-6 mt-6 text-center animate-fade-in">
        <div className="relative z-10">
          <HiQuestionMarkCircle className="mx-auto text-ink-2 w-12 h-12 mb-3" />
          <h3 className="text-lg font-display font-semibold text-ink">Nothing to analyze yet</h3>
          <p className="text-ink-2 text-sm mt-2">
            {metadata?.reason || metadata?.error || 'Insufficient content for analysis. Paste the full job posting text for best results.'}
          </p>
          <p className="text-ink-3 text-[12px] mt-3">This didn&rsquo;t count against your daily scans.</p>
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

        {/* Blind-spot note — the most common scam format leaves no keyword trace at all */}
        {verdictKey === 'safe' && (
          <p className="text-[13px] text-ink-2 leading-relaxed mt-4 pt-4 border-t border-edge">
            {BLIND_SPOT_NOTE}
          </p>
        )}

        <p className="text-[12px] text-ink-2 leading-relaxed mt-4">
          Skeptik reports signals, not verdicts. It misses scams and it flags real jobs. Use it
          alongside your own judgment, never instead of it.{' '}
          {/* Appears on shared pages too, so a wrongly flagged employer has somewhere to go —
              and it is our only channel for real-world false-positive reports. */}
          <a
            href="mailto:support@skeptik.app?subject=Incorrect%20scan%20result"
            className="text-ink-2 underline hover:text-ink transition-colors"
          >
            Report an incorrect result
          </a>.
        </p>

        {/* Metadata */}
        {metadata && (
          <p className="text-center text-[11px] text-ink-3 font-mono mt-5">
            Scanned {formatDate(metadata.analyzedAt)}
            {metadata.rulesChecked != null && ` \u00B7 ${metadata.rulesChecked} rules`}
            {metadata.flagsFound != null && ` \u00B7 ${metadata.flagsFound} indicators`}
          </p>
        )}
      </div>
    </div>
  )
}

export default ScanResult
