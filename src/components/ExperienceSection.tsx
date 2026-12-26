import { Briefcase, Calendar, Layers, TrendingUp } from "lucide-react";

interface ExperienceItem {
  role: string;
  organization: string;
  period: string;
  type: string;
  summary: string;
  highlights: string[];
  tags: string[];
}

const EXPERIENCES: ExperienceItem[] = [
  {
    role: "Equity Research & Financial Modeling Analyst",
    organization: "Independent Research & Coverage · ranjeetxop.in",
    period: "2024 — Present",
    type: "Valuation & Research",
    summary:
      "Conducting bottom-up fundamental analysis across listed Indian FinTech, BFSI, and technology-enabled compounders with full 3-statement and DCF valuation frameworks.",
    highlights: [
      "Built dynamic 5-year DCF, trading comparables, and sensitivity models to test intrinsic value across bear, base, and bull cases.",
      "Authored structured investment memos covering unit economics, capital allocation, ROE decomposition, and competitive moats.",
      "Developed interactive web-based valuation tools to make institutional DCF assumptions transparent and testable.",
    ],
    tags: ["DCF Modeling", "3-Statement Models", "Sensitivity Analysis", "BFSI & FinTech"],
  },
  {
    role: "FinTech Strategy & Analytics Fellow",
    organization: "PGDM in FinTech Capstone & Applied Projects",
    period: "2023 — 2025",
    type: "FinTech & Product",
    summary:
      "Specialized in digital payments infrastructure, credit risk analytics, wealth-tech platforms, and regulatory compliance across the Indian financial ecosystem.",
    highlights: [
      "Analyzed UPI, Account Aggregator, and embedded finance monetization models to benchmark unit economics and take-rates.",
      "Designed credit-scoring and portfolio risk dashboards integrating macro indicators and financial ratios.",
      "Evaluated SEBI & RBI regulatory frameworks impacting digital lending, brokerages, and research advisory platforms.",
    ],
    tags: ["Digital Payments", "Credit Analytics", "WealthTech", "RBI / SEBI Frameworks"],
  },
  {
    role: "Corporate Finance & Valuation Intern",
    organization: "Advisory & Financial Analytics",
    period: "2023 — 2024",
    type: "Corporate Finance",
    summary:
      "Supported corporate valuation engagements, pitch decks, and financial due diligence for mid-market growth businesses.",
    highlights: [
      "Normalized historical financial statements, calculated working capital schedules, and benchmarked WACC assumptions.",
      "Prepared sector multiples dashboards (EV/EBITDA, P/E, EV/Sales) and quarterly earnings trackers.",
      "Automated recurring ratio extraction and peer-comparison tables, cutting model refresh time significantly.",
    ],
    tags: ["WACC & Cost of Capital", "Comps Benchmarking", "Due Diligence", "Excel Modeling"],
  },
];

export default function ExperienceSection() {
  return (
    <section id="experience" className="border-b border-slate-200/80 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-emerald-700">
            <Briefcase className="h-3.5 w-3.5" />
            Experience &amp; Track Record
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Applied Finance, Valuation &amp; FinTech
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Combining rigorous financial statement analysis with a builder&apos;s
            mindset across equity research, corporate valuation, and FinTech
            systems.
          </p>
        </div>

        <div className="mt-12 space-y-6">
          {EXPERIENCES.map((exp) => (
            <article
              key={exp.role}
              className="group rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs transition-all hover:border-slate-300 hover:shadow-md sm:p-8"
            >
              <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start">
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                    <Layers className="h-3.5 w-3.5" />
                    {exp.type}
                  </div>
                  <h3 className="mt-1.5 text-xl font-bold text-slate-950">
                    {exp.role}
                  </h3>
                  <p className="mt-0.5 text-sm font-medium text-slate-600">
                    {exp.organization}
                  </p>
                </div>

                <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-xs font-medium text-slate-700">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {exp.period}
                </span>
              </div>

              <p className="mt-5 text-sm leading-relaxed text-slate-600 sm:text-base">
                {exp.summary}
              </p>

              <ul className="mt-4 space-y-2.5">
                {exp.highlights.map((bullet) => (
                  <li
                    key={bullet}
                    className="flex items-start gap-2.5 text-sm text-slate-700"
                  >
                    <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 flex flex-wrap gap-2">
                {exp.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
