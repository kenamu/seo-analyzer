"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { TrendPointDTO } from "@/types/gsc";

const chartConfig = {
  clicks: { label: "Clicks", color: "var(--chart-1)" },
  impressions: { label: "Impressions", color: "var(--chart-2)" },
} satisfies ChartConfig;

function formatDateLabel(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function PerformanceChart({
  points,
  currentPeriodStart,
}: {
  points: TrendPointDTO[];
  currentPeriodStart: string;
}) {
  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-[280px] w-full">
      <LineChart data={points} margin={{ left: 12, right: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={32}
          tickFormatter={formatDateLabel}
        />
        <YAxis yAxisId="clicks" tickLine={false} axisLine={false} width={40} />
        <YAxis yAxisId="impressions" orientation="right" tickLine={false} axisLine={false} width={48} />
        <ReferenceLine
          x={currentPeriodStart}
          yAxisId="clicks"
          stroke="var(--border)"
          strokeDasharray="4 4"
          label={{
            value: "Current period",
            position: "insideTopRight",
            fontSize: 11,
            fill: "var(--muted-foreground)",
          }}
        />
        <ChartTooltip
          content={<ChartTooltipContent labelFormatter={(value) => formatDateLabel(String(value))} />}
        />
        <Line
          yAxisId="clicks"
          type="monotone"
          dataKey="clicks"
          stroke="var(--color-clicks)"
          strokeWidth={2}
          dot={false}
        />
        <Line
          yAxisId="impressions"
          type="monotone"
          dataKey="impressions"
          stroke="var(--color-impressions)"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
