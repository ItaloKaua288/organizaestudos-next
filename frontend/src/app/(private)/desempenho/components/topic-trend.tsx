"use client";

import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";
import { QuestionTopicDailyPoint } from "@/types/question";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { formatPercent, percentOf } from "./performance-utils";
import { useTarget } from "./target";

export const TOPIC_MIN_QUESTIONS = 10;
export const TOPIC_MIN_DAYS = 2;
const STABLE_BAND = 5;

export type TopicEvolution = {
    points: { date: string; total: number; correct: number; percent: number }[];
    total: number;
    verdict: "up" | "down" | "stable" | "few";
    /** Acerto da primeira metade das questões (cronológico) e da segunda. */
    first: number | null;
    second: number | null;
    delta: number | null;
};

/** Divide as questões do assunto em duas metades (por quantidade, em ordem cronológica) e compara o acerto. */
export function analyzeTopic(points: QuestionTopicDailyPoint[]): TopicEvolution {
    const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
    const total = sorted.reduce((sum, p) => sum + p.total, 0);
    const mapped = sorted.map((p) => ({ ...p, percent: percentOf(p.correct, p.total) }));
    if (sorted.length < TOPIC_MIN_DAYS || total < TOPIC_MIN_QUESTIONS) {
        return { points: mapped, total, verdict: "few", first: null, second: null, delta: null };
    }
    const half = total / 2;
    let seen = 0;
    let t1 = 0, c1 = 0, t2 = 0, c2 = 0;
    for (const p of sorted) {
        // Um dia que cruza o meio é repartido proporcionalmente.
        const inFirst = Math.max(0, Math.min(p.total, half - seen));
        const ratio = p.total > 0 ? inFirst / p.total : 0;
        t1 += inFirst;
        c1 += p.correct * ratio;
        t2 += p.total - inFirst;
        c2 += p.correct * (1 - ratio);
        seen += p.total;
    }
    const first = t1 > 0 ? (c1 / t1) * 100 : 0;
    const second = t2 > 0 ? (c2 / t2) * 100 : 0;
    const delta = Math.round((second - first) * 10) / 10;
    const verdict = delta >= STABLE_BAND ? "up" : delta <= -STABLE_BAND ? "down" : "stable";
    return { points: mapped, total, verdict, first, second, delta };
}

const VERDICT = {
    up: { label: "Evoluindo", icon: ArrowUpRight, cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
    down: { label: "Regredindo", icon: ArrowDownRight, cls: "bg-red-500/15 text-red-600 dark:text-red-400" },
    stable: { label: "Estável", icon: Minus, cls: "bg-foreground/8 text-muted-foreground" },
    few: { label: "Poucos dados", icon: Minus, cls: "bg-foreground/8 text-muted-foreground" },
} as const;

export function TopicVerdictChip({ evolution, className }: { evolution: TopicEvolution; className?: string }) {
    const v = VERDICT[evolution.verdict];
    const Icon = v.icon;
    const title =
        evolution.verdict === "few"
            ? `Precisa de pelo menos ${TOPIC_MIN_DAYS} dias de estudo e ${TOPIC_MIN_QUESTIONS} questões para avaliar a evolução`
            : `Primeira metade das questões: ${formatPercent(Math.round(evolution.first ?? 0))} · segunda metade: ${formatPercent(Math.round(evolution.second ?? 0))}`;
    return (
        <span title={title} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", v.cls, className)}>
            <Icon className="h-3 w-3" aria-hidden />
            {v.label}
            {evolution.delta !== null && evolution.verdict !== "stable" && (
                <span className="tabular-nums">{evolution.delta > 0 ? "+" : ""}{formatPercent(Math.round(evolution.delta))}</span>
            )}
        </span>
    );
}

const round = (v: number) => Math.round(v * 100) / 100;
const H = 110;
const PAD = { l: 32, r: 8, t: 8, b: 20 };

const shortDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dayNumber = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;

const TONE = {
    up: "#10b981",
    down: "#ef4444",
    stable: "#3b82f6",
    few: "#3b82f6",
} as const;

export function TopicTrendChart({ evolution }: { evolution: TopicEvolution; color?: string }) {
    const target = useTarget();
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    const [hover, setHover] = useState<number | null>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const update = () => setWidth(Math.round(el.clientWidth));
        update();
        const observer = new ResizeObserver(update);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const { points } = evolution;
    if (points.length === 0) return null;
    const color = TONE[evolution.verdict];

    const values = points.map((p) => p.percent);
    let lo = Math.min(...values, target);
    let hi = Math.max(...values, target);
    lo = Math.max(0, Math.floor((lo - 5) / 10) * 10);
    hi = Math.min(100, Math.ceil((hi + 5) / 10) * 10);
    if (hi - lo < 20) lo = Math.max(0, hi - 20);

    const W = Math.max(width, 240);
    const innerW = W - PAD.l - PAD.r;
    const innerH = H - PAD.t - PAD.b;
    const d0 = dayNumber(points[0].date);
    const span = dayNumber(points[points.length - 1].date) - d0;
    const x = (date: string) => round(PAD.l + (span === 0 ? innerW / 2 : ((dayNumber(date) - d0) / span) * innerW));
    const y = (v: number) => round(PAD.t + (1 - (v - lo) / (hi - lo)) * innerH);
    const maxTotal = Math.max(...points.map((p) => p.total));
    const radius = (total: number) => round(3 + (total / maxTotal) * 2);
    const ticks = [lo, round((lo + hi) / 2), hi];
    const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.date)} ${y(p.percent)}`).join(" ");
    const hasHalves = evolution.first !== null && evolution.second !== null;
    const active = hover !== null ? points[hover] : null;

    return (
        <div ref={ref} className="relative w-full pt-1">
            {width > 0 && (
                <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-full" role="img" aria-label="Evolução do acerto neste assunto ao longo do tempo" onMouseLeave={() => setHover(null)}>
                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-foreground/10" strokeWidth={1} />
                            <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" className="fill-muted-foreground" fontSize={10}>{t}%</text>
                        </g>
                    ))}
                    {target >= lo && target <= hi && (
                        <>
                            <line x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} stroke="currentColor" className="text-primary/70" strokeWidth={1} strokeDasharray="4 4" />
                        </>
                    )}
                    {points.length > 1 && <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />}
                    {points.map((p, i) => (
                        <g key={p.date} onMouseEnter={() => setHover(i)}>
                            <circle cx={x(p.date)} cy={y(p.percent)} r={14} fill="transparent" />
                            <circle cx={x(p.date)} cy={y(p.percent)} r={hover === i ? radius(p.total) + 1.5 : radius(p.total)} fill={color} stroke="var(--card, var(--background, #fff))" strokeWidth={1.5} />
                        </g>
                    ))}
                    <text x={PAD.l} y={H - 6} className="fill-muted-foreground" fontSize={10}>{shortDate(points[0].date)}</text>
                    {points.length > 1 && (
                        <text x={W - PAD.r} y={H - 6} textAnchor="end" className="fill-muted-foreground" fontSize={10}>{shortDate(points[points.length - 1].date)}</text>
                    )}
                </svg>
            )}
            {active && (
                <div
                    className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
                    style={{ left: Math.min(Math.max(x(active.date) + 4, 50), W - 40), top: y(active.percent) - 6 }}
                >
                    <span className="font-semibold tabular-nums">{formatPercent(active.percent)}</span> · {active.correct} de {active.total} · {shortDate(active.date)}
                </div>
            )}
            <p className="pt-1 text-xs text-muted-foreground">
                {hasHalves ? (
                    <>
                        Primeira metade <span className="font-medium tabular-nums text-foreground">{formatPercent(Math.round(evolution.first!))}</span> → segunda metade{" "}
                        <span className="font-medium tabular-nums" style={{ color }}>{formatPercent(Math.round(evolution.second!))}</span>
                        <span className="text-muted-foreground/70"> · linha tracejada = sua meta</span>
                    </>
                ) : (
                    `Registre mais questões (mín. ${TOPIC_MIN_QUESTIONS} em ${TOPIC_MIN_DAYS} dias) para ver a tendência.`
                )}
            </p>
        </div>
    );
}
