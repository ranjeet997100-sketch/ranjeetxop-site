import { TrendingUp } from "lucide-react";

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-200 bg-slate-950 text-slate-400">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-emerald-400 ring-1 ring-slate-800">
              <TrendingUp className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">Ranjeet Sharma</p>
              <p className="font-mono text-xs text-slate-400">
                PGDM FinTech · FMVA® · NISM Series XV · ranjeetxop.in
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs font-medium">
            <a href="#about" className="hover:text-white">
              About
            </a>
            <a href="#experience" className="hover:text-white">
              Experience
            </a>
            <a href="#certifications" className="hover:text-white">
              Certifications
            </a>
            <a href="#dcf-lab" className="hover:text-white">
              DCF Lab
            </a>
            <a href="#contact" className="hover:text-white">
              Contact
            </a>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-800/80 pt-6 text-xs leading-relaxed text-slate-500">
          <p>
            <strong className="font-semibold text-slate-400">Disclaimer:</strong>{" "}
            The DCF Valuation Lab on ranjeetxop.in is an interactive educational
            and analytical tool for illustrative modeling only and does not
            constitute investment advice or a solicitation to buy or sell any
            security.
          </p>
          <p className="mt-2">
            © {year} Ranjeet Sharma (ranjeetxop.in). Built with Next.js &amp;
            Tailwind CSS.
          </p>
        </div>
      </div>
    </footer>
  );
}
