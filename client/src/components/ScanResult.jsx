import { HiQuestionMarkCircle } from 'react-icons/hi'

const VERDICT_CONFIG = {
  safe: {
    label: 'Looks Safe',
    bgClass: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
    ringClass: 'text-emerald-500',
  },
  suspicious: {
    label: 'Suspicious',
    bgClass: 'bg-amber-500/20 text-amber-400 border border-amber-500/30',
    ringClass: 'text-amber-500',
  },
  likely_scam: {
    label: 'Likely Scam',
    bgClass: 'bg-orange-500/20 text-orange-400 border border-orange-500/30',
    ringClass: 'text-orange-500',
  },
  scam: {
    label: 'Scam Detected',
    bgClass: 'bg-red-500/20 text-red-400 border border-red-500/30',
    ringClass: 'text-red-500',
  },
  inconclusive: {
    label: 'Inconclusive',
    bgClass: 'bg-slate-500/20 text-slate-400 border border-slate-500/30',
    ringClass: 'text-slate-500',
  },
}

const SEVERITY_CONFIG = {
  low: { label: 'Low', dotClass: 'bg-blue-400' },
  medium: { label: 'Medium', dotClass: 'bg-amber-400' },
  high: { label: 'High', dotClass: 'bg-orange-500' },
  critical: { label: 'Critical', dotClass: 'bg-red-500' },
}

function ScoreRing({ score, colorClass }) {
  const circumference = 2 * Math.PI * 45
  const offset = circumference - (score / 100) * circumference

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg className="w-32 h-32" viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          className="text-slate-700"
        />
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          className={colorClass}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 50 50)"
          style={{ transition: 'stroke-dashoffset 0.8s ease-out' }}
        />
      </svg>
      <span className="absolute text-3xl font-bold text-white">{score}</span>
    </div>
  )
}

function FlagCard({ flag }) {
  const severity = SEVERITY_CONFIG[flag.severity] || SEVERITY_CONFIG.medium

  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4 space-y-2">
      <div className="flex items-center gap-2">
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${severity.dotClass}`} />
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {severity.label}
        </span>
      </div>
      <p className="text-slate-200 text-sm">{flag.description}</p>
      {flag.evidence && (
        <blockquote className="bg-slate-700/50 rounded px-3 py-2 text-xs text-slate-400 italic border-l-2 border-slate-600 line-clamp-3">
          {flag.evidence}
        </blockquote>
      )}
    </div>
  )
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
  const verdictConfig = VERDICT_CONFIG[verdict] || VERDICT_CONFIG.inconclusive

  // Inconclusive state - distinct muted design, no score
  if (verdict === 'inconclusive') {
    return (
      <div className="animate-fade-in bg-slate-800 border border-slate-700 rounded-xl p-6 text-center space-y-4">
        <HiQuestionMarkCircle className="mx-auto text-slate-400 w-16 h-16" />
        <h3 className="text-xl font-semibold text-slate-300">Analysis Inconclusive</h3>
        <p className="text-slate-400">
          {metadata?.error || 'We could not determine a result for this input.'}
        </p>
        <p className="text-sm text-slate-500">
          Try pasting the job posting text directly instead.
        </p>
      </div>
    )
  }

  // Normal result state
  return (
    <div className="animate-fade-in space-y-6">
      {/* Score and verdict */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 flex flex-col items-center gap-4">
        <ScoreRing score={trustScore} colorClass={verdictConfig.ringClass} />
        <span className={`inline-block px-4 py-1.5 rounded-full text-sm font-semibold ${verdictConfig.bgClass}`}>
          {verdictConfig.label}
        </span>
      </div>

      {/* Red flags */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 space-y-4">
        <h3 className="text-lg font-semibold text-slate-200">
          {flags && flags.length > 0 ? 'Red Flags Found' : 'No Red Flags Detected'}
        </h3>
        {flags && flags.length > 0 ? (
          <div className="space-y-3">
            {flags.map((flag, i) => (
              <FlagCard key={`${flag.rule}-${i}`} flag={flag} />
            ))}
          </div>
        ) : (
          <p className="text-slate-400 text-sm">
            No red flags detected in this posting.
          </p>
        )}
      </div>

      {/* Metadata footer */}
      {metadata && (
        <p className="text-center text-xs text-slate-500">
          Analyzed on {formatDate(metadata.analyzedAt)}
          {metadata.rulesChecked != null && ` \u2022 ${metadata.rulesChecked} rules checked`}
          {metadata.flagsFound != null && ` \u2022 ${metadata.flagsFound} flags found`}
        </p>
      )}

      {/* Advisory disclaimer */}
      <p className="text-center text-xs text-slate-500 leading-relaxed">
        This analysis is for educational purposes only and is not a guarantee.
        Always use your own judgment before applying to or accepting any job offer.
      </p>
    </div>
  )
}

export default ScanResult
