"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardChartData } from "../dashboard.types";

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const formatJuta = (value: number) =>
  `Rp ${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value)} jt`;

export function DashboardChart({ chart }: { chart: DashboardChartData }) {
  const hasMonthlyToggle = Boolean(chart.monthlyPoints?.length && chart.summary);
  const [viewMode, setViewMode] = useState<"monthly" | "cumulative">("monthly");

  const showMonthlyBars = hasMonthlyToggle && viewMode === "monthly";
  const maxPaguJuta = chart.summary
    ? Math.max(1, Number((chart.summary.pagu / 1_000_000).toFixed(2)))
    : undefined;

  const common = (
    <>
      <CartesianGrid strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
      <YAxis
        allowDecimals={!showMonthlyBars}
        tick={{ fontSize: 11 }}
        width={52}
        domain={
          !showMonthlyBars && chart.type === "area" && maxPaguJuta
            ? [0, maxPaguJuta]
            : undefined
        }
      />
      <Tooltip
        formatter={(value) =>
          chart.summary ? formatJuta(Number(value ?? 0)) : String(value ?? 0)
        }
        contentStyle={{
          background: "var(--card)",
          border: "1px solid var(--border)",
          borderRadius: "12px",
          fontSize: "12px",
        }}
      />
      <Legend wrapperStyle={{ fontSize: "11px" }} />
    </>
  );

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h2 className="text-base font-bold text-foreground">{chart.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {showMonthlyBars
              ? "Nominal realisasi kuitansi selesai per bulan (dalam juta rupiah)."
              : chart.description}
          </p>
        </div>
        {hasMonthlyToggle && (
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1 self-start">
            <button
              type="button"
              onClick={() => setViewMode("monthly")}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                viewMode === "monthly"
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Realisasi Bulanan
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cumulative")}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                viewMode === "cumulative"
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Akumulasi vs Pagu
            </button>
          </div>
        )}
      </div>

      {/* Ringkasan Progress Serapan DIPA */}
      {chart.summary && (
        <div className="mt-4 mb-5 rounded-xl border border-border/80 bg-muted/25 p-3.5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Pagu DIPA
              </span>
              <p className="font-extrabold text-foreground text-sm">
                {formatRupiah(chart.summary.pagu)}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Realisasi ({chart.summary.percent.toFixed(1).replace(".", ",")}%)
              </span>
              <p className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                {formatRupiah(chart.summary.realisasi)}
              </p>
            </div>
            <div className="sm:text-right">
              <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Sisa Pagu
              </span>
              <p className="font-extrabold text-primary text-sm">
                {formatRupiah(chart.summary.sisa)}
              </p>
            </div>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-border/60">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
              style={{
                width: `${Math.min(
                  100,
                  chart.summary.realisasi > 0
                    ? Math.max(2, chart.summary.percent)
                    : 0,
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {showMonthlyBars ? (
            <BarChart data={chart.monthlyPoints}>
              {common}
              <Bar
                dataKey="primary"
                name="Realisasi Bulanan"
                fill="var(--primary)"
                radius={[6, 6, 0, 0]}
                maxBarSize={42}
              />
            </BarChart>
          ) : chart.type === "bar" ? (
            <BarChart data={chart.points}>
              {common}
              <Bar
                dataKey="primary"
                name={chart.primaryLabel}
                fill="var(--primary)"
                radius={[4, 4, 0, 0]}
              />
              {chart.secondaryLabel && (
                <Bar
                  dataKey="secondary"
                  name={chart.secondaryLabel}
                  fill="var(--accent)"
                  radius={[4, 4, 0, 0]}
                />
              )}
            </BarChart>
          ) : chart.type === "line" ? (
            <LineChart data={chart.points}>
              {common}
              <Line
                type="monotone"
                dataKey="primary"
                name={chart.primaryLabel}
                stroke="var(--primary)"
                strokeWidth={3}
                dot={{ r: 4, fill: "var(--primary)" }}
              />
            </LineChart>
          ) : (
            <AreaChart data={chart.points}>
              {common}
              <Area
                type="monotone"
                dataKey="primary"
                name={chart.primaryLabel}
                stroke="var(--primary)"
                fill="var(--primary)"
                fillOpacity={0.08}
                strokeWidth={2}
              />
              {chart.secondaryLabel && (
                <Area
                  type="monotone"
                  dataKey="secondary"
                  name={chart.secondaryLabel}
                  stroke="#059669"
                  fill="#059669"
                  fillOpacity={0.22}
                  strokeWidth={2.5}
                />
              )}
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
}
