"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sliders,
  Sparkles,
} from "lucide-react";
import {
  buildSensitivityMatrix,
  calculateDcf,
  CurrencyMode,
  DCF_PRESETS,
  DcfInputs,
  formatMoney,
  formatSharePrice,
} from "@/lib/dcf";

export default function DcfValuationLab() {
  const [activePresetId, setActivePresetId] = useState<string>(
    DCF_PRESETS[0].id
  );
  const [currency, setCurrency] = useState<CurrencyMode>("INR");
  const [inputs, setInputs] = useState<DcfInputs>(DCF_PRESETS[0].inputs);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const result = useMemo(() => calculateDcf(inputs), [inputs]);
  const sensitivity = useMemo(() => buildSensitivityMatrix(inputs), [inputs]);

  function updateField<K extends keyof DcfInputs>(key: K, value: DcfInputs[K]) {
    setActivePresetId("custom");
    setInputs((prev) => ({ ...prev, [key]: value }));
  }

  function applyPreset(presetId: string) {
    const preset = DCF_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setInputs(preset.inputs);
  }

  const pvFcfPct = Math.max(
    0,
    Math.min(100, 100 - result.terminalShareOfEv)
  );
  const pvTvPct = Math.max(0, Math.min(100, result.terminalShareOfEv));

  return (
    <section
      id="dcf-lab"
      className="relative bg-slate-50 py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Header Row */}
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-emerald-700">
              <Calculator className="h-3.5 w-3.5" />
              Interactive Valuation Engine
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              DCF Valuation Lab
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Adjust revenue growth, operating margin, and discount rate (WACC)
              in real time to inspect 5-year unlevered free cash flows, terminal
              value, and implied share price.
            </p>
          </div>

          {/* Currency & Reset Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Currency selector"
              className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
            >
              <button
                type="button"
                onClick={() => setCurrency("INR")}
                className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                  currency === "INR"
                    ? "bg-slate-950 text-white"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                ₹ Cr (INR)
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                  currency === "USD"
                    ? "bg-slate-950 text-white"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                $M (USD)
              </button>
            </div>

            <button
              type="button"
              onClick={() => applyPreset(DCF_PRESETS[0].id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Scenario Presets */}
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {DCF_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`rounded-xl border p-4 text-left transition-all ${
                  active
                    ? "border-emerald-500 bg-white shadow-sm ring-1 ring-emerald-500/30"
                    : "border-slate-200 bg-white/80 hover:border-slate-300 hover:bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-950">
                    {preset.name}
                  </span>
                  {active && (
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">{preset.tagline}</p>
              </button>
            );
          })}
        </div>

        {/* Main Workspace Grid */}
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Left Panel: Sliders & Assumptions */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-950">
                  Core Valuation Drivers
                </h3>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                5Y Explicit + TV
              </span>
            </div>

            <div className="mt-6 space-y-6">
              {/* Revenue Growth Rate Slider */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="slider-growth"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Revenue Growth Rate (CAGR)
                  </label>
                  <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold text-emerald-800 tabular-nums">
                    {inputs.revenueGrowthRate.toFixed(1)}%
                  </span>
                </div>
                <input
                  id="slider-growth"
                  type="range"
                  min={0}
                  max={40}
                  step={0.5}
                  value={inputs.revenueGrowthRate}
                  onChange={(e) =>
                    updateField("revenueGrowthRate", parseFloat(e.target.value))
                  }
                  className="dcf-slider mt-3"
                />
                <div className="mt-1.5 flex justify-between font-mono text-[11px] text-slate-400">
                  <span>0%</span>
                  <span>20%</span>
                  <span>40%</span>
                </div>
              </div>

              {/* Operating / EBIT Margin Slider */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="slider-margin"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Operating Margin (EBIT %)
                  </label>
                  <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold text-emerald-800 tabular-nums">
                    {inputs.ebitMargin.toFixed(1)}%
                  </span>
                </div>
                <input
                  id="slider-margin"
                  type="range"
                  min={5}
                  max={50}
                  step={0.5}
                  value={inputs.ebitMargin}
                  onChange={(e) =>
                    updateField("ebitMargin", parseFloat(e.target.value))
                  }
                  className="dcf-slider mt-3"
                />
                <div className="mt-1.5 flex justify-between font-mono text-[11px] text-slate-400">
                  <span>5%</span>
                  <span>25%</span>
                  <span>50%</span>
                </div>
              </div>

              {/* Discount Rate / WACC Slider */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="slider-wacc"
                    className="text-sm font-semibold text-slate-800"
                  >
                    Discount Rate (WACC)
                  </label>
                  <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-sm font-bold text-white tabular-nums">
                    {inputs.discountRate.toFixed(2)}%
                  </span>
                </div>
                <input
                  id="slider-wacc"
                  type="range"
                  min={6}
                  max={20}
                  step={0.25}
                  value={inputs.discountRate}
                  onChange={(e) =>
                    updateField("discountRate", parseFloat(e.target.value))
                  }
                  className="dcf-slider mt-3"
                />
                <div className="mt-1.5 flex justify-between font-mono text-[11px] text-slate-400">
                  <span>6%</span>
                  <span>13%</span>
                  <span>20%</span>
                </div>
              </div>
            </div>

            {result.spreadWarning && (
              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  WACC is close to or below Terminal Growth Rate (
                  {inputs.terminalGrowthRate}%). Terminal growth has been capped
                  to maintain a valid Gordon Growth spread.
                </span>
              </div>
            )}

            {/* Collapsible Advanced Assumptions */}
            <div className="mt-6 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowAdvanced((prev) => !prev)}
                className="flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-600 hover:text-slate-950"
              >
                <span>Fine-Tune Model Assumptions</span>
                {showAdvanced ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              {showAdvanced && (
                <div className="mt-4 grid grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="inp-base-rev"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Base Revenue ({currency === "INR" ? "₹ Cr" : "$M"})
                    </label>
                    <input
                      id="inp-base-rev"
                      type="number"
                      min={10}
                      step={50}
                      value={inputs.baseRevenue}
                      onChange={(e) =>
                        updateField(
                          "baseRevenue",
                          Math.max(10, Number(e.target.value) || 0)
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inp-term-g"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Terminal Growth (%)
                    </label>
                    <input
                      id="inp-term-g"
                      type="number"
                      min={0}
                      max={8}
                      step={0.25}
                      value={inputs.terminalGrowthRate}
                      onChange={(e) =>
                        updateField(
                          "terminalGrowthRate",
                          Math.min(8, Math.max(0, Number(e.target.value) || 0))
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inp-tax"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Effective Tax Rate (%)
                    </label>
                    <input
                      id="inp-tax"
                      type="number"
                      min={0}
                      max={45}
                      step={1}
                      value={inputs.taxRate}
                      onChange={(e) =>
                        updateField(
                          "taxRate",
                          Math.min(45, Math.max(0, Number(e.target.value) || 0))
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inp-reinv"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Reinvestment (% Rev)
                    </label>
                    <input
                      id="inp-reinv"
                      type="number"
                      min={0}
                      max={20}
                      step={0.5}
                      value={inputs.reinvestmentRate}
                      onChange={(e) =>
                        updateField(
                          "reinvestmentRate",
                          Math.min(20, Math.max(0, Number(e.target.value) || 0))
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inp-net-debt"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Net Debt ({currency === "INR" ? "₹ Cr" : "$M"})
                    </label>
                    <input
                      id="inp-net-debt"
                      type="number"
                      step={50}
                      value={inputs.netDebt}
                      onChange={(e) =>
                        updateField("netDebt", Number(e.target.value) || 0)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inp-shares"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Shares ({currency === "INR" ? "Cr" : "M"})
                    </label>
                    <input
                      id="inp-shares"
                      type="number"
                      min={0.1}
                      step={1}
                      value={inputs.sharesOutstanding}
                      onChange={(e) =>
                        updateField(
                          "sharesOutstanding",
                          Math.max(0.1, Number(e.target.value) || 0.1)
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Live Valuation Output */}
          <div className="space-y-6 lg:col-span-7">
            {/* KPI Summary Card */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-6 text-white shadow-lg">
              <div className="grid gap-5 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
                    Implied Share Price
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums sm:text-3xl">
                    {formatSharePrice(result.impliedSharePrice, currency)}
                  </p>
                  <p className="mt-1 text-[11px] text-emerald-200/80">
                    Equity Value / {inputs.sharesOutstanding}{" "}
                    {currency === "INR" ? "Cr" : "M"} sh.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    Enterprise Value
                  </p>
                  <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums sm:text-2xl">
                    {formatMoney(result.enterpriseValue, currency)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                    {result.evToRevenue.toFixed(1)}x Rev ·{" "}
                    {result.evToEbit.toFixed(1)}x EBIT
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    Equity Value
                  </p>
                  <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums sm:text-2xl">
                    {formatMoney(result.equityValue, currency)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                    Net Debt: {formatMoney(inputs.netDebt, currency)}
                  </p>
                </div>
              </div>

              {/* Enterprise Value Composition Bar */}
              <div className="mt-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-300">
                    PV of 5Y Cash Flows:{" "}
                    <strong className="font-mono text-white tabular-nums">
                      {formatMoney(result.sumPvOfFcf, currency)} (
                      {pvFcfPct.toFixed(1)}%)
                    </strong>
                  </span>
                  <span className="text-slate-300">
                    PV of Terminal Value:{" "}
                    <strong className="font-mono text-emerald-400 tabular-nums">
                      {formatMoney(result.pvOfTerminalValue, currency)} (
                      {pvTvPct.toFixed(1)}%)
                    </strong>
                  </span>
                </div>
                <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="bg-sky-400 transition-all duration-300"
                    style={{ width: `${pvFcfPct}%` }}
                  />
                  <div
                    className="bg-emerald-400 transition-all duration-300"
                    style={{ width: `${pvTvPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Sensitivity Analysis Matrix */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-950">
                    Implied Share Price Sensitivity
                  </h3>
                  <p className="text-xs text-slate-500">
                    WACC (rows) vs. Revenue Growth CAGR (columns)
                  </p>
                </div>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                  Base Case Highlighted
                </span>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[440px] border-collapse text-right font-mono text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 text-left font-semibold">
                        WACC \ Growth
                      </th>
                      {sensitivity.growthSteps.map((gVal) => (
                        <th key={gVal} className="px-2 py-2 font-semibold">
                          {gVal.toFixed(1)}%
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sensitivity.waccSteps.map((waccVal, rowIdx) => (
                      <tr
                        key={waccVal}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="py-2 pr-3 text-left font-semibold text-slate-700">
                          {waccVal.toFixed(2)}%
                        </td>
                        {sensitivity.matrix[rowIdx].map((price, colIdx) => {
                          const isCenter = rowIdx === 2 && colIdx === 2;
                          return (
                            <td
                              key={`${rowIdx}-${colIdx}`}
                              className={`px-2 py-2 ${
                                isCenter
                                  ? "rounded-md bg-emerald-600 font-bold text-white"
                                  : "text-slate-700"
                              }`}
                            >
                              {formatSharePrice(price, currency)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Live 5-Year DCF Valuation Table */}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                5-Year Projected DCF Valuation Schedule
              </h3>
              <p className="text-xs text-slate-500">
                All monetary figures in{" "}
                {currency === "INR" ? "Indian Rupees (₹ Crores)" : "US Dollars ($ Millions)"}.
                Terminal Value computed via Gordon Growth ({inputs.terminalGrowthRate}%).
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-slate-500">
              Tax: {inputs.taxRate}% · Reinvestment: {inputs.reinvestmentRate}% of Rev
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-right font-mono text-xs tabular-nums sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="rounded-tl-lg px-3 py-3 text-left font-sans text-xs font-semibold uppercase tracking-wider">
                    Line Item
                  </th>
                  {result.projections.map((p) => (
                    <th key={p.year} className="px-3 py-3 font-semibold">
                      {p.label}
                    </th>
                  ))}
                  <th className="rounded-tr-lg bg-emerald-50/80 px-3 py-3 font-semibold text-emerald-900">
                    Terminal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="px-3 py-2.5 text-left font-sans font-medium text-slate-900">
                    Revenue
                  </td>
                  {result.projections.map((p) => (
                    <td key={p.year} className="px-3 py-2.5">
                      {formatMoney(p.revenue, currency)}
                    </td>
                  ))}
                  <td className="bg-emerald-50/30 px-3 py-2.5 text-slate-400">
                    —
                  </td>
                </tr>

                <tr>
                  <td className="px-3 py-2.5 text-left font-sans font-medium text-slate-900">
                    Operating Income (EBIT)
                  </td>
                  {result.projections.map((p) => (
                    <td key={p.year} className="px-3 py-2.5">
                      {formatMoney(p.ebit, currency)}
                    </td>
                  ))}
                  <td className="bg-emerald-50/30 px-3 py-2.5 text-slate-400">
                    —
                  </td>
                </tr>

                <tr>
                  <td className="px-3 py-2.5 text-left font-sans text-slate-600">
                    Less: Cash Taxes ({inputs.taxRate}%)
                  </td>
                  {result.projections.map((p) => (
                    <td key={p.year} className="px-3 py-2.5 text-slate-500">
                      ({formatMoney(p.taxes, currency)})
                    </td>
                  ))}
                  <td className="bg-emerald-50/30 px-3 py-2.5 text-slate-400">
                    —
                  </td>
                </tr>

                <tr>
                  <td className="px-3 py-2.5 text-left font-sans font-medium text-slate-900">
                    NOPAT
                  </td>
                  {result.projections.map((p) => (
                    <td key={p.year} className="px-3 py-2.5">
                      {formatMoney(p.nopat, currency)}
                    </td>
                  ))}
                  <td className="bg-emerald-50/30 px-3 py-2.5 text-slate-400">
                    —
                  </td>
                </tr>

                <tr>
                  <td className="px-3 py-2.5 text-left font-sans text-slate-600">
                    Less: Net Reinvestment ({inputs.reinvestmentRate}%)
                  </td>
                  {result.projections.map((p) => (
                    <td key={p.year} className="px-3 py-2.5 text-slate-500">
                      ({formatMoney(p.reinvestment, currency)})
                    </td>
                  ))}
                  <td className="bg-emerald-50/30 px-3 py-2.5 text-slate-400">
                    —
                  </td>
                </tr>

                <tr className="bg-slate-50/80 font-semibold text-slate-950">
                  <td className="px-3 py-3 text-left font-sans">
                    Unlevered Free Cash Flow (UFCF)
                  </td>
                  {result.projections.map((p) => (
                    <td key={p.year} className="px-3 py-3">
                      {formatMoney(p.ufcf, currency)}
                    </td>
                  ))}
                  <td className="bg-emerald-50/60 px-3 py-3 text-emerald-950">
                    {formatMoney(result.terminalValue, currency)}
                  </td>
                </tr>

                <tr>
                  <td className="px-3 py-2.5 text-left font-sans text-slate-600">
                    Discount Factor (@ {inputs.discountRate.toFixed(2)}%)
                  </td>
                  {result.projections.map((p) => (
                    <td key={p.year} className="px-3 py-2.5 text-slate-500">
                      {p.discountFactor.toFixed(4)}x
                    </td>
                  ))}
                  <td className="bg-emerald-50/30 px-3 py-2.5 text-slate-500">
                    {result.projections[4].discountFactor.toFixed(4)}x
                  </td>
                </tr>

                <tr className="bg-slate-950 font-bold text-white">
                  <td className="rounded-bl-lg px-3 py-3.5 text-left font-sans">
                    Present Value (PV)
                  </td>
                  {result.projections.map((p) => (
                    <td key={p.year} className="px-3 py-3.5">
                      {formatMoney(p.pvOfUfcf, currency)}
                    </td>
                  ))}
                  <td className="rounded-br-lg bg-emerald-600 px-3 py-3.5 text-white">
                    {formatMoney(result.pvOfTerminalValue, currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
