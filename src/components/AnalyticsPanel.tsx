"use client";

import { useMemo } from "react";
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  Clock,
  Coins,
  Flame,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  TrendingUp,
} from "lucide-react";
import { EMAIL_CREDIT_COST } from "@/lib/credits";
import { computeContactMetrics } from "@/lib/excel";
import { DailySendStats, HrContact } from "@/lib/types";

interface AnalyticsPanelProps {
  contacts: HrContact[];
  credits: number;
  creditsUsed: number;
  dailyStats: DailySendStats;
  onOpenBuyCredits: () => void;
}

interface SegmentStat {
  label: string;
  contacted: number;
  replies: number;
  interviews: number;
  replyRate: number;
}

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function AnalyticsPanel({
  contacts,
  credits,
  creditsUsed,
  dailyStats,
  onOpenBuyCredits,
}: AnalyticsPanelProps) {
  const metrics = useMemo(() => computeContactMetrics(contacts), [contacts]);

  // Total dispatched includes Sent + Replied + Interview + Bounced
  const totalDispatched =
    metrics.sentCount +
    metrics.repliedCount +
    metrics.interviewCount +
    metrics.bouncedCount;

  const totalReplies = metrics.repliedCount + metrics.interviewCount;
  const replyRate =
    totalDispatched > 0 ? (totalReplies / totalDispatched) * 100 : 0;
  const interviewRate =
    totalDispatched > 0 ? (metrics.interviewCount / totalDispatched) * 100 : 0;
  const bounceRate =
    totalDispatched > 0 ? (metrics.bouncedCount / totalDispatched) * 100 : 0;

  const estimatedEmailsRemaining = Math.floor(credits / EMAIL_CREDIT_COST);
  const effectiveCreditsUsed = Math.max(
    creditsUsed,
    totalDispatched * EMAIL_CREDIT_COST
  );
  const totalCreditsPool = effectiveCreditsUsed + credits;
  const remainingPct =
    totalCreditsPool > 0
      ? Math.round((credits / totalCreditsPool) * 100)
      : 0;

  // Weekly velocity (last 7 calendar days) merging dailyStats.history + contact.sentAt dates
  const weeklyVelocity = useMemo(() => {
    const mergedCounts = new Map<string, number>();

    for (const [k, v] of Object.entries(dailyStats.history ?? {})) {
      mergedCounts.set(k, Math.max(mergedCounts.get(k) ?? 0, v));
    }

    const fromContacts = new Map<string, number>();
    for (const c of contacts) {
      if (!c.sentAt) continue;
      const parsed = new Date(c.sentAt);
      if (Number.isNaN(parsed.getTime())) continue;
      const key = toDateKey(parsed);
      fromContacts.set(key, (fromContacts.get(key) ?? 0) + 1);
    }
    for (const [k, v] of fromContacts.entries()) {
      mergedCounts.set(k, Math.max(mergedCounts.get(k) ?? 0, v));
    }

    const days: Array<{
      dateKey: string;
      dayLabel: string;
      shortDate: string;
      count: number;
    }> = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const dateKey = toDateKey(d);
      days.push({
        dateKey,
        dayLabel: d.toLocaleDateString("en-US", { weekday: "short" }),
        shortDate: d.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
        }),
        count: mergedCounts.get(dateKey) ?? 0,
      });
    }

    // Current consecutive sending streak (days ending today or yesterday)
    let streak = 0;
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i].count > 0) {
        streak++;
      } else if (i === days.length - 1) {
        // Allow streak to continue if user hasn't sent yet today
        continue;
      } else {
        break;
      }
    }

    const maxCount = Math.max(5, ...days.map((d) => d.count));
    const weekTotal = days.reduce((sum, d) => sum + d.count, 0);

    return { days, streak, maxCount, weekTotal };
  }, [contacts, dailyStats.history]);

  // Top performing Cities & Categories
  const { topCities, topCategories } = useMemo(() => {
    const cityMap = new Map<string, SegmentStat>();
    const catMap = new Map<string, SegmentStat>();

    for (const c of contacts) {
      const isDispatched =
        c.status === "Sent" ||
        c.status === "Replied" ||
        c.status === "Interview" ||
        c.status === "Bounced";
      if (!isDispatched) continue;

      const isReply = c.status === "Replied" || c.status === "Interview";
      const isInterview = c.status === "Interview";

      const city = c.corporateOfficeLocation.trim() || "Unspecified";
      const prevCity = cityMap.get(city) ?? {
        label: city,
        contacted: 0,
        replies: 0,
        interviews: 0,
        replyRate: 0,
      };
      prevCity.contacted++;
      if (isReply) prevCity.replies++;
      if (isInterview) prevCity.interviews++;
      prevCity.replyRate = (prevCity.replies / prevCity.contacted) * 100;
      cityMap.set(city, prevCity);

      const cat = c.category.trim() || "Uncategorized";
      const prevCat = catMap.get(cat) ?? {
        label: cat,
        contacted: 0,
        replies: 0,
        interviews: 0,
        replyRate: 0,
      };
      prevCat.contacted++;
      if (isReply) prevCat.replies++;
      if (isInterview) prevCat.interviews++;
      prevCat.replyRate = (prevCat.replies / prevCat.contacted) * 100;
      catMap.set(cat, prevCat);
    }

    const sortSegments = (map: Map<string, SegmentStat>) =>
      Array.from(map.values())
        .sort((a, b) => {
          if (b.replyRate !== a.replyRate) return b.replyRate - a.replyRate;
          return b.contacted - a.contacted;
        })
        .slice(0, 6);

    return {
      topCities: sortSegments(cityMap),
      topCategories: sortSegments(catMap),
    };
  }, [contacts]);

  return (
    <div className="space-y-6">
      {/* Top 5 Conversion KPI Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Sent</span>
            <Send className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-950 tabular-nums">
            {totalDispatched}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Today: {dailyStats.sentCount} / {dailyStats.dailyLimit} cap
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Reply Rate</span>
            <MessageSquare className="h-3.5 w-3.5 text-sky-600" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-sky-700 tabular-nums">
            {replyRate.toFixed(1)}%
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {totalReplies} total responses
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Interview Rate</span>
            <TrendingUp className="h-3.5 w-3.5 text-violet-600" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-violet-700 tabular-nums">
            {interviewRate.toFixed(1)}%
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {metrics.interviewCount} interview callbacks
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Bounce Rate</span>
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {bounceRate.toFixed(1)}%
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {metrics.bouncedCount} bounced emails
          </p>
        </div>

        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:col-span-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Follow-ups Due</span>
            <Clock className="h-3.5 w-3.5 text-rose-500" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-950 tabular-nums">
            {metrics.followUpDueCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Sent 7+ days ago
          </p>
        </div>
      </div>

      {/* Middle Row: Weekly Outreach Velocity SVG Chart + Credits Wallet Card */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Lightweight SVG Weekly Outreach Velocity Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-indigo-600" />
              <div>
                <h2 className="text-sm font-bold text-slate-950">
                  Weekly Outreach Velocity
                </h2>
                <p className="text-[11px] text-slate-500">
                  Last 7 days · {weeklyVelocity.weekTotal} emails sent this week
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-mono text-xs font-bold text-amber-900">
              <Flame className="h-3.5 w-3.5 text-amber-600" />
              {weeklyVelocity.streak}d Streak
            </span>
          </div>

          <div className="mt-5">
            <svg
              viewBox="0 0 420 155"
              className="h-44 w-full"
              role="img"
              aria-label="Weekly outreach velocity bar chart"
            >
              {/* Horizontal subtle reference lines */}
              <line
                x1="12"
                y1="20"
                x2="408"
                y2="20"
                stroke="#e2e8f0"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <line
                x1="12"
                y1="70"
                x2="408"
                y2="70"
                stroke="#e2e8f0"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <line
                x1="12"
                y1="120"
                x2="408"
                y2="120"
                stroke="#cbd5e1"
                strokeWidth="1"
              />

              {weeklyVelocity.days.map((day, idx) => {
                const slotWidth = 400 / 7;
                const barWidth = 30;
                const x = 14 + idx * slotWidth + (slotWidth - barWidth) / 2;
                const maxBarHeight = 96;
                const barHeight =
                  day.count > 0
                    ? Math.max(
                        8,
                        Math.round((day.count / weeklyVelocity.maxCount) * maxBarHeight)
                      )
                    : 4;
                const y = 120 - barHeight;
                const isToday = idx === weeklyVelocity.days.length - 1;

                return (
                  <g key={day.dateKey}>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      rx={6}
                      fill={
                        day.count === 0
                          ? "#e2e8f0"
                          : isToday
                            ? "#059669"
                            : "#0f172a"
                      }
                    />
                    <text
                      x={x + barWidth / 2}
                      y={y - 5}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={day.count > 0 ? "#0f172a" : "#94a3b8"}
                    >
                      {day.count}
                    </text>
                    <text
                      x={x + barWidth / 2}
                      y="136"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight={isToday ? "700" : "500"}
                      fill={isToday ? "#0f172a" : "#64748b"}
                    >
                      {day.dayLabel}
                    </text>
                    <text
                      x={x + barWidth / 2}
                      y="149"
                      textAnchor="middle"
                      fontSize="8.5"
                      fill="#94a3b8"
                    >
                      {day.shortDate}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Credits Used vs. Remaining */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950 p-5 text-white shadow-sm lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-amber-400">
                <Coins className="h-3.5 w-3.5" />
                Prepaid Credits Wallet
              </span>
              <button
                type="button"
                onClick={onOpenBuyCredits}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Buy Credits
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
                <p className="text-[11px] text-slate-400">Credits Remaining</p>
                <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                  {credits}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-400">
                  ~{estimatedEmailsRemaining} emails left
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
                <p className="text-[11px] text-slate-400">Credits Used</p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-200 tabular-nums">
                  {effectiveCreditsUsed}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {EMAIL_CREDIT_COST} credits / email
                </p>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Remaining Balance Share</span>
                <span className="font-mono font-bold">{remainingPct}%</span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${remainingPct}%` }}
                />
              </div>
            </div>
          </div>

          <p className="mt-5 text-[11px] text-slate-400">
            Failed email sends and test emails to yourself cost{" "}
            <strong className="text-slate-200">0 credits</strong>. Recharge
            packs start at ₹50 (10 emails) with up to 15% off.
          </p>
        </div>
      </div>

      {/* Bottom Row: Top Performing Cities & Categories */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Top Performing Cities */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
            <MapPin className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-950">
              Top Performing Cities
            </h3>
          </div>

          {topCities.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Send outreach emails and mark replies to see city-wise reply
              performance.
            </p>
          ) : (
            <div className="mt-3.5 space-y-3">
              {topCities.map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      {row.label}
                    </span>
                    <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                      {row.replies}/{row.contacted} replies (
                      <strong className="text-emerald-700">
                        {row.replyRate.toFixed(0)}%
                      </strong>
                      )
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{
                        width: `${Math.max(4, Math.round(row.replyRate))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Performing Categories */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
            <Briefcase className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-950">
              Top Performing Categories
            </h3>
          </div>

          {topCategories.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Assign categories (FinTech, Finance, Equity Research, Banking Ops)
              and send emails to track domain conversion rates.
            </p>
          ) : (
            <div className="mt-3.5 space-y-3">
              {topCategories.map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      {row.label}
                    </span>
                    <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                      {row.replies}/{row.contacted} replies (
                      <strong className="text-emerald-700">
                        {row.replyRate.toFixed(0)}%
                      </strong>
                      )
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-600"
                      style={{
                        width: `${Math.max(4, Math.round(row.replyRate))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
