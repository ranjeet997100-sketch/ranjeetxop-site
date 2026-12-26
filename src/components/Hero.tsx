import {
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  Calculator,
  CheckCircle2,
  MapPin,
} from "lucide-react";

const CREDENTIAL_PILLS = [
  "PGDM in FinTech",
  "FMVA® Certified",
  "NISM Series XV (Research Analyst)",
];

const FOCUS_METRICS = [
  {
    label: "Core Domain",
    value: "Equity & FinTech",
    sub: "Fundamental valuation & digital finance",
  },
  {
    label: "Valuation Stack",
    value: "3-Statement & DCF",
    sub: "Comps, sensitivity & scenario modeling",
  },
  {
    label: "Regulatory Standard",
    value: "NISM Series XV",
    sub: "SEBI-recognized research framework",
  },
];

export default function Hero() {
  return (
    <section
      id="about"
      className="relative overflow-hidden border-b border-slate-200/80 bg-white"
    >
      {/* Subtle architectural grid background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:24px_24px] opacity-40"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-emerald-100/60 blur-3xl"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-22 lg:px-8 lg:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Left column */}
          <div className="lg:col-span-7">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              FinTech Strategist &amp; Equity Research Analyst
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl lg:text-[3.35rem] lg:leading-[1.1]">
              Ranjeet Sharma
            </h1>
            <p className="mt-3 text-lg font-medium text-slate-600 sm:text-xl">
              Bridging institutional financial modeling, equity research, and
              modern FinTech products.
            </p>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600">
              I hold a <strong className="font-semibold text-slate-900">PGDM in FinTech</strong>,
              am a <strong className="font-semibold text-slate-900">Financial Modeling &amp; Valuation Analyst (FMVA®)</strong>,
              and am certified in <strong className="font-semibold text-slate-900">NISM Series XV (Research Analyst)</strong>.
              I dissect business fundamentals, build decision-ready valuation models,
              and translate financial mechanics into clean analytical tools.
            </p>

            {/* Credential pills */}
            <div className="mt-6 flex flex-wrap gap-2.5">
              {CREDENTIAL_PILLS.map((pill) => (
                <span
                  key={pill}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {pill}
                </span>
              ))}
            </div>

            {/* CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <a
                href="#dcf-lab"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-slate-800"
              >
                <Calculator className="h-4 w-4 text-emerald-400" />
                Try Interactive DCF Lab
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#experience"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50"
              >
                <Briefcase className="h-4 w-4 text-slate-500" />
                View Experience
              </a>
              <a
                href="#contact"
                className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-semibold text-slate-700 transition-colors hover:text-emerald-700"
              >
                Get in touch →
              </a>
            </div>
          </div>

          {/* Right column: Executive Dossier Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-6 text-white shadow-xl sm:p-7">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                    Analyst Profile
                  </p>
                  <p className="mt-0.5 text-base font-semibold text-white">
                    ranjeetxop.in
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300">
                  <MapPin className="h-3 w-3 text-emerald-400" />
                  India
                </span>
              </div>

              <div className="mt-5 space-y-4">
                {FOCUS_METRICS.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-400">
                        {item.label}
                      </span>
                      <BarChart3 className="h-3.5 w-3.5 text-emerald-400" />
                    </div>
                    <p className="mt-1 text-base font-semibold text-white">
                      {item.value}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">{item.sub}</p>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Award className="h-4.5 w-4.5 text-emerald-400" />
                  <span className="text-xs font-medium text-emerald-100">
                    Open to Equity Research, Valuation &amp; FinTech roles
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
