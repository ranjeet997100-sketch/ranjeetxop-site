export type CurrencyMode = "INR" | "USD";

export interface DcfInputs {
  baseRevenue: number; // in ₹ Cr or $M
  revenueGrowthRate: number; // percentage, e.g. 16 for 16%
  ebitMargin: number; // percentage, e.g. 22 for 22%
  discountRate: number; // WACC percentage, e.g. 11.5 for 11.5%
  terminalGrowthRate: number; // percentage, e.g. 4.5 for 4.5%
  taxRate: number; // percentage, e.g. 25 for 25%
  reinvestmentRate: number; // CapEx - D&A + NWC as % of Revenue, e.g. 4%
  netDebt: number; // Debt - Cash (can be negative for net cash)
  sharesOutstanding: number; // in Cr (INR mode) or Millions (USD mode)
}

export interface DcfYearProjection {
  year: number;
  label: string;
  revenue: number;
  ebit: number;
  taxes: number;
  nopat: number;
  reinvestment: number;
  ufcf: number;
  discountFactor: number;
  pvOfUfcf: number;
}

export interface DcfResult {
  projections: DcfYearProjection[];
  sumPvOfFcf: number;
  terminalValue: number;
  pvOfTerminalValue: number;
  enterpriseValue: number;
  equityValue: number;
  impliedSharePrice: number;
  evToRevenue: number;
  evToEbit: number;
  terminalShareOfEv: number;
  spreadWarning: boolean;
}

export interface DcfPreset {
  id: string;
  name: string;
  tagline: string;
  inputs: DcfInputs;
}

export const DCF_PRESETS: DcfPreset[] = [
  {
    id: "fintech-growth",
    name: "FinTech / SaaS Compounder",
    tagline: "High top-line expansion, asset-light reinvestment",
    inputs: {
      baseRevenue: 1200,
      revenueGrowthRate: 22,
      ebitMargin: 24,
      discountRate: 12,
      terminalGrowthRate: 5,
      taxRate: 25,
      reinvestmentRate: 3,
      netDebt: -250,
      sharesOutstanding: 10,
    },
  },
  {
    id: "quality-compounder",
    name: "Mature Quality Franchise",
    tagline: "Steady double-digit growth, resilient operating margins",
    inputs: {
      baseRevenue: 4500,
      revenueGrowthRate: 12,
      ebitMargin: 20,
      discountRate: 10.5,
      terminalGrowthRate: 4.5,
      taxRate: 25,
      reinvestmentRate: 4,
      netDebt: 300,
      sharesOutstanding: 25,
    },
  },
  {
    id: "industrial-value",
    name: "Capital-Intensive Industrial",
    tagline: "Moderate growth, higher reinvestment needs",
    inputs: {
      baseRevenue: 8000,
      revenueGrowthRate: 8,
      ebitMargin: 14,
      discountRate: 11,
      terminalGrowthRate: 3.5,
      taxRate: 25,
      reinvestmentRate: 5.5,
      netDebt: 1400,
      sharesOutstanding: 40,
    },
  },
];

export function calculateDcf(inputs: DcfInputs): DcfResult {
  const {
    baseRevenue,
    revenueGrowthRate,
    ebitMargin,
    discountRate,
    terminalGrowthRate,
    taxRate,
    reinvestmentRate,
    netDebt,
    sharesOutstanding,
  } = inputs;

  const g = revenueGrowthRate / 100;
  const margin = ebitMargin / 100;
  const wacc = discountRate / 100;
  const tax = taxRate / 100;
  const reinv = reinvestmentRate / 100;

  // Guard against WACC <= terminalGrowthRate in Gordon Growth formula
  const spreadWarning = discountRate <= terminalGrowthRate + 0.5;
  const safeTerminalG = spreadWarning
    ? Math.max(0, (discountRate - 1.0) / 100)
    : terminalGrowthRate / 100;

  const projections: DcfYearProjection[] = [];
  let currentRevenue = baseRevenue;
  let sumPvOfFcf = 0;

  for (let year = 1; year <= 5; year++) {
    currentRevenue = currentRevenue * (1 + g);
    const ebit = currentRevenue * margin;
    const taxes = ebit > 0 ? ebit * tax : 0;
    const nopat = ebit - taxes;
    const reinvestment = currentRevenue * reinv;
    const ufcf = nopat - reinvestment;
    const discountFactor = 1 / Math.pow(1 + wacc, year);
    const pvOfUfcf = ufcf * discountFactor;

    sumPvOfFcf += pvOfUfcf;

    projections.push({
      year,
      label: `FY+${year}`,
      revenue: currentRevenue,
      ebit,
      taxes,
      nopat,
      reinvestment,
      ufcf,
      discountFactor,
      pvOfUfcf,
    });
  }

  const year5Ufcf = projections[4].ufcf;
  const terminalValue =
    (year5Ufcf * (1 + safeTerminalG)) / Math.max(0.005, wacc - safeTerminalG);
  const pvOfTerminalValue = terminalValue / Math.pow(1 + wacc, 5);

  const enterpriseValue = sumPvOfFcf + pvOfTerminalValue;
  const equityValue = enterpriseValue - netDebt;
  const impliedSharePrice =
    sharesOutstanding > 0 ? equityValue / sharesOutstanding : 0;

  const baseEbit = baseRevenue * margin;
  const evToRevenue = baseRevenue > 0 ? enterpriseValue / baseRevenue : 0;
  const evToEbit = baseEbit > 0 ? enterpriseValue / baseEbit : 0;
  const terminalShareOfEv =
    enterpriseValue !== 0 ? (pvOfTerminalValue / enterpriseValue) * 100 : 0;

  return {
    projections,
    sumPvOfFcf,
    terminalValue,
    pvOfTerminalValue,
    enterpriseValue,
    equityValue,
    impliedSharePrice,
    evToRevenue,
    evToEbit,
    terminalShareOfEv,
    spreadWarning,
  };
}

export function buildSensitivityMatrix(inputs: DcfInputs): {
  waccSteps: number[];
  growthSteps: number[];
  matrix: number[][];
} {
  const waccSteps = [-1.5, -0.75, 0, 0.75, 1.5].map((d) =>
    Number(Math.max(4, inputs.discountRate + d).toFixed(2))
  );
  const growthSteps = [-4, -2, 0, 2, 4].map((d) =>
    Number(Math.max(0, inputs.revenueGrowthRate + d).toFixed(1))
  );

  const matrix = waccSteps.map((wacc) =>
    growthSteps.map((revGrowth) => {
      const res = calculateDcf({
        ...inputs,
        discountRate: wacc,
        revenueGrowthRate: revGrowth,
      });
      return res.impliedSharePrice;
    })
  );

  return { waccSteps, growthSteps, matrix };
}

export function formatMoney(
  value: number,
  currency: CurrencyMode,
  decimals = 0
): string {
  const symbol = currency === "INR" ? "₹" : "$";
  const suffix = currency === "INR" ? " Cr" : "M";
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${value < 0 ? "-" : ""}${symbol}${formatted}${suffix}`;
}

export function formatSharePrice(value: number, currency: CurrencyMode): string {
  const symbol = currency === "INR" ? "₹" : "$";
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${value < 0 ? "-" : ""}${symbol}${formatted}`;
}
