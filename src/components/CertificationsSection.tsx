import { Award, BookOpen, GraduationCap, ShieldCheck } from "lucide-react";

const CREDENTIALS = [
  {
    code: "PGDM · FinTech",
    title: "Post Graduate Diploma in Management (FinTech)",
    issuer: "Specialization in Financial Technology & Markets",
    icon: GraduationCap,
    accent: "text-emerald-700 bg-emerald-50 border-emerald-200",
    description:
      "Graduate management training centered on digital banking, payments architecture, algorithmic & quantitative finance, risk management, and financial product strategy.",
    competencies: [
      "FinTech Business Models",
      "Risk & Regulatory Tech",
      "Corporate Finance",
      "Financial Analytics",
    ],
  },
  {
    code: "FMVA®",
    title: "Financial Modeling & Valuation Analyst",
    issuer: "Corporate Finance Institute (CFI)",
    icon: Award,
    accent: "text-sky-700 bg-sky-50 border-sky-200",
    description:
      "Hands-on global certification validating institutional-grade 3-statement financial modeling, DCF & comparable company valuation, sensitivity analysis, and capital budgeting.",
    competencies: [
      "3-Statement Modeling",
      "DCF & Comps Valuation",
      "Scenario & Sensitivity",
      "M&A & Budgeting",
    ],
  },
  {
    code: "NISM Series XV",
    title: "Research Analyst Certification Examination",
    issuer: "National Institute of Securities Markets (SEBI)",
    icon: ShieldCheck,
    accent: "text-amber-700 bg-amber-50 border-amber-200",
    description:
      "Statutory Indian securities market credential covering fundamental equity & economic analysis, industry frameworks, valuation principles, and SEBI Research Analyst regulations.",
    competencies: [
      "Equity Research Standards",
      "Macro & Sector Analysis",
      "Financial Statement Quality",
      "SEBI Compliance",
    ],
  },
];

const TOOLKIT = [
  "Discounted Cash Flow (DCF)",
  "Relative Valuation (EV/EBITDA, P/E, P/B)",
  "3-Statement Financial Modeling",
  "WACC & Cost of Capital",
  "Excel & Financial Shortcuts",
  "Python / Data Analysis",
  "FinTech Unit Economics",
  "SEBI & RBI Regulatory Analysis",
];

export default function CertificationsSection() {
  return (
    <section
      id="certifications"
      className="border-b border-slate-200/80 bg-white py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-emerald-700">
            <BookOpen className="h-3.5 w-3.5" />
            Credentials &amp; Education
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Certifications &amp; Academic Foundation
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Formal credentials spanning FinTech management, global financial
            modeling standards, and Indian capital markets research.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {CREDENTIALS.map((cred) => {
            const Icon = cred.icon;
            return (
              <div
                key={cred.code}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/60 p-6 transition-all hover:border-slate-300 hover:bg-white hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold ${cred.accent}`}
                    >
                      {cred.code}
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 shadow-2xs">
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-bold leading-snug text-slate-950">
                    {cred.title}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    {cred.issuer}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {cred.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-200/80 pt-4">
                  <div className="flex flex-wrap gap-1.5">
                    {cred.competencies.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Core Toolkit strip */}
        <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-950 p-6 text-white sm:p-7">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-emerald-400">
                Analytical Toolkit
              </p>
              <p className="mt-1 text-sm text-slate-300">
                Core methodologies applied in research notes and valuation
                models.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 md:max-w-2xl md:justify-end">
              {TOOLKIT.map((tool) => (
                <span
                  key={tool}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200"
                >
                  {tool}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
