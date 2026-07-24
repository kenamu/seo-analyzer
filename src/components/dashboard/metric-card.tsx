import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MetricComparisonDTO } from "@/types/gsc";

type MetricFormat = "number" | "percent" | "position";

function formatValue(value: number, format: MetricFormat): string {
  if (format === "percent") return `${(value * 100).toFixed(1)}%`;
  if (format === "position") return value.toFixed(1);
  return Math.round(value).toLocaleString();
}

/**
 * Never a naive green-for-up/red-for-down: whether a change is an
 * "improvement" depends on the metric (a lower average position is better, a
 * lower click count is not), so callers pass lowerIsBetter explicitly.
 */
export function MetricCard({
  label,
  format,
  comparison,
  lowerIsBetter = false,
}: {
  label: string;
  format: MetricFormat;
  comparison: MetricComparisonDTO;
  lowerIsBetter?: boolean;
}) {
  const { current, absoluteChange, percentChange } = comparison;
  const direction =
    absoluteChange == null || absoluteChange === 0 ? "flat" : absoluteChange > 0 ? "up" : "down";
  const isImprovement = direction === "flat" ? null : lowerIsBetter ? direction === "down" : direction === "up";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        <p className="text-2xl font-semibold tabular-nums">{formatValue(current, format)}</p>

        {direction === "flat" ? (
          <p className="text-xs text-muted-foreground">No change vs. previous period</p>
        ) : (
          <p
            className={cn(
              "flex items-center gap-1 text-xs font-medium",
              isImprovement
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400",
            )}
          >
            <span aria-hidden>{direction === "up" ? "↑" : "↓"}</span>
            <span>
              {percentChange != null
                ? `${Math.abs(percentChange).toFixed(1)}%`
                : Math.abs(absoluteChange as number).toLocaleString()}
            </span>
            <span className="font-normal text-muted-foreground">vs. previous period</span>
          </p>
        )}

        {lowerIsBetter && <p className="text-[11px] text-muted-foreground">Lower is better</p>}
      </CardContent>
    </Card>
  );
}
