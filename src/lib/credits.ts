export type CreditPackId = "50" | "200" | "400" | "1000";

export interface CreditPack {
  id: CreditPackId;
  name: string;
  credits: number;
  emails: number;
  baseInr: number;
  discountPct: number;
  finalInr: number;
  amountPaise: number;
  badge?: string;
}

export const EMAIL_CREDIT_COST = 5;

/**
 * Authoritative server-side Razorpay recharge packs.
 * Amounts are computed strictly on the server — client prices are never trusted.
 */
export const CREDIT_PACKS: readonly CreditPack[] = [
  {
    id: "50",
    name: "Starter",
    credits: 50,
    emails: 10,
    baseInr: 50,
    discountPct: 0,
    finalInr: 50,
    amountPaise: 5000,
  },
  {
    id: "200",
    name: "Growth",
    credits: 200,
    emails: 40,
    baseInr: 200,
    discountPct: 5,
    finalInr: 190,
    amountPaise: 19000,
    badge: "5% OFF",
  },
  {
    id: "400",
    name: "Pro",
    credits: 400,
    emails: 80,
    baseInr: 400,
    discountPct: 10,
    finalInr: 360,
    amountPaise: 36000,
    badge: "10% OFF",
  },
  {
    id: "1000",
    name: "Max Value",
    credits: 1000,
    emails: 200,
    baseInr: 1000,
    discountPct: 15,
    finalInr: 850,
    amountPaise: 85000,
    badge: "15% OFF",
  },
] as const;

export function getCreditPackById(id: string | undefined): CreditPack | null {
  if (!id) return null;
  return CREDIT_PACKS.find((p) => p.id === id) ?? null;
}

export function getCreditPackByPaise(amountPaise: number): CreditPack | null {
  return CREDIT_PACKS.find((p) => p.amountPaise === amountPaise) ?? null;
}
