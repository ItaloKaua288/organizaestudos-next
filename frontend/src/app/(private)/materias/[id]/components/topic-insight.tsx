"use client";

import { formatPercent, getLevel } from "@/app/(private)/desempenho/components/performance-utils";
import { TopicEvolution } from "@/app/(private)/desempenho/components/topic-trend";
import { cn } from "@/lib/utils";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

export type TopicPerformance = {
    total: number;
    correct: number;
    percent: number;
    /** Quando as questões deste assunto foram registradas pela última vez (ISO). */
    lastAnsweredAt?: string | null;
};

const TREND = {
    up: { icon: ArrowUpRight, cls: "text-emerald-600 dark:text-emerald-400", label: "Evoluindo" },
    down: { icon: ArrowDownRight, cls: "text-red-600 dark:text-red-400", label: "Regredindo" },
    stable: { icon: Minus, cls: "text-muted-foreground", label: "Estável" },
} as const;

/** Acerto do assunto em questões + seta de tendência, no fim da linha do assunto. */
export function TopicInsight({ performance, evolution }: { performance: TopicPerformance | undefined; evolution: TopicEvolution | undefined }) {
    if (!performance || performance.total === 0) {
        return <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline sm:w-32 sm:text-right">Sem questões</span>;
    }

    const level = getLevel(performance.percent);
    const trend = evolution && evolution.verdict !== "few" ? TREND[evolution.verdict] : null;
    const TrendIcon = trend?.icon;
    const detail =
        evolution && evolution.verdict !== "few" && evolution.delta !== null
            ? `${trend!.label}: ${formatPercent(Math.round(evolution.first ?? 0))} → ${formatPercent(Math.round(evolution.second ?? 0))}`
            : "Poucos dados para avaliar a evolução";

    return (
        <span
            className="flex shrink-0 items-center justify-end gap-1.5 text-xs tabular-nums sm:w-32"
            title={`${performance.correct} acertos em ${performance.total} questões · ${detail}`}
        >
            <span className="hidden text-muted-foreground sm:inline">{performance.correct}/{performance.total}</span>
            <span className={cn("font-semibold", level.text)}>{formatPercent(performance.percent)}</span>
            {TrendIcon && <TrendIcon className={cn("size-3.5", trend!.cls)} aria-label={trend!.label} />}
        </span>
    );
}
