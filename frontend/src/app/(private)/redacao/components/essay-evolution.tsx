"use client";

import { useLocalSetting } from "@/app/(private)/desempenho/components/local-setting";
import { getLevel } from "@/app/(private)/desempenho/components/performance-utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Essay } from "@/types/essay";
import { ArrowDownRight, ArrowUpRight, Minus, Target } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CriterionStat, MIN_ESSAYS_FOR_TREND, SeriesPoint, Trend, chronological, criterionStats, trendOf } from "./essay-analysis";
import { formatDay, formatScore } from "./essay-utils";

const round = (value: number) => Math.round(value * 100) / 100;
const round1 = (value: number) => Math.round(value * 10) / 10;
const pct = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1).replace(".", ",")}%`;
const dayNumber = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
const shortDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const VERDICT = {
    up: { label: "Evoluindo", icon: ArrowUpRight, cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", color: "#10b981" },
    down: { label: "Regredindo", icon: ArrowDownRight, cls: "bg-red-500/15 text-red-600 dark:text-red-400", color: "#ef4444" },
    stable: { label: "Estável", icon: Minus, cls: "bg-foreground/8 text-muted-foreground", color: "#3b82f6" },
    few: { label: "Poucos dados", icon: Minus, cls: "bg-foreground/8 text-muted-foreground", color: "#3b82f6" },
} as const;

function VerdictChip({ trend, className }: { trend: Trend; className?: string }) {
    const v = VERDICT[trend.verdict];
    const Icon = v.icon;
    const title = trend.verdict === "few" ? `Precisa de pelo menos ${MIN_ESSAYS_FOR_TREND} redações para avaliar a evolução` : `Primeira metade das redações: ${pct(trend.first ?? 0)} · segunda metade: ${pct(trend.second ?? 0)}`;
    return (
        <span title={title} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", v.cls, className)}>
            <Icon className="size-3" aria-hidden />
            {v.label}
            {trend.delta !== null && trend.verdict !== "stable" && <span className="tabular-nums">{trend.delta > 0 ? "+" : ""}{pct(Math.round(trend.delta))}</span>}
        </span>
    );
}

const H = 190;
const PAD = { l: 36, r: 10, t: 10, b: 22 };

function LineChart({ points, color, goal }: { points: SeriesPoint[]; color: string; goal: number | null }) {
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

    const values = points.map((point) => point.percent);
    let lo = Math.min(...values, goal ?? 100);
    let hi = Math.max(...values, goal ?? 0);
    lo = Math.max(0, Math.floor((lo - 8) / 10) * 10);
    hi = Math.min(100, Math.ceil((hi + 8) / 10) * 10);
    if (hi - lo < 20) lo = Math.max(0, hi - 20);
    // Intervalo múltiplo de 20 para o eixo ter marcas redondas (ex.: 40, 60, 80).
    if ((hi - lo) % 20 !== 0) {
        if (hi < 100) hi += 10;
        else lo = Math.max(0, lo - 10);
    }

    const W = Math.max(width, 260);
    const innerW = W - PAD.l - PAD.r;
    const innerH = H - PAD.t - PAD.b;
    const d0 = dayNumber(points[0].date);
    const span = dayNumber(points[points.length - 1].date) - d0;
    // Com todas as redações no mesmo dia, espalha os pontos; senão a posição segue a data.
    const x = (point: SeriesPoint, index: number) =>
        round(PAD.l + (span === 0 ? (points.length === 1 ? innerW / 2 : (index / (points.length - 1)) * innerW) : ((dayNumber(point.date) - d0) / span) * innerW));
    const y = (v: number) => round(PAD.t + (1 - (v - lo) / (hi - lo)) * innerH);
    const ticks = [lo, round((lo + hi) / 2), hi];
    const line = points.map((point, i) => `${i === 0 ? "M" : "L"}${x(point, i)} ${y(point.percent)}`).join(" ");
    const active = hover !== null ? points[hover] : null;

    return (
        <div ref={ref} className="relative w-full" onMouseLeave={() => setHover(null)}>
            {width > 0 && (
                <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-full" role="img" aria-label="Evolução da nota ao longo do tempo">
                    {ticks.map((t) => (
                        <g key={t}>
                            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-foreground/10" strokeWidth={1} />
                            <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" className="fill-muted-foreground" fontSize={10}>{Math.round(t)}%</text>
                        </g>
                    ))}
                    {goal !== null && goal >= lo && goal <= hi && (
                        <line x1={PAD.l} x2={W - PAD.r} y1={y(goal)} y2={y(goal)} stroke="currentColor" className="text-primary/70" strokeWidth={1} strokeDasharray="4 4"><title>{`Sua meta: ${goal}%`}</title></line>
                    )}
                    {points.length > 1 && <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />}
                    {points.map((point, i) => (
                        <g key={`${point.id}-${i}`} onMouseEnter={() => setHover(i)}>
                            <circle cx={x(point, i)} cy={y(point.percent)} r={14} fill="transparent" />
                            <circle cx={x(point, i)} cy={y(point.percent)} r={hover === i ? 5.5 : 4} fill={color} stroke="var(--card, var(--background, #fff))" strokeWidth={1.5} />
                        </g>
                    ))}
                    <text x={PAD.l} y={H - 6} className="fill-muted-foreground" fontSize={10}>{shortDate(points[0].date)}</text>
                    {points.length > 1 && <text x={W - PAD.r} y={H - 6} textAnchor="end" className="fill-muted-foreground" fontSize={10}>{shortDate(points[points.length - 1].date)}</text>}
                </svg>
            )}
            {active && hover !== null && (
                <div
                    className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
                    style={{ left: Math.min(Math.max(x(active, hover), 60), W - 60), top: y(active.percent) - 8 }}
                >
                    <span className="font-semibold tabular-nums">{pct(round1(active.percent))}</span> · {active.detail} · {shortDate(active.date)}
                </div>
            )}
        </div>
    );
}

export function EssayEvolution({ essays }: { essays: Essay[] }) {
    const [goalRaw, setGoalRaw] = useLocalSetting("redacao-meta");
    const [selected, setSelected] = useState("__total");

    const ordered = useMemo(() => chronological(essays), [essays]);
    const criteria = useMemo(() => criterionStats(essays), [essays]);

    const goalNumber = Number(goalRaw);
    const goal = goalRaw !== "" && Number.isFinite(goalNumber) && goalNumber >= 1 && goalNumber <= 100 ? goalNumber : null;

    if (essays.length < 2) {
        return (
            <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                    Registre pelo menos 2 redações para ver a evolução da sua nota.
                </CardContent>
            </Card>
        );
    }

    const totalPoints: SeriesPoint[] = ordered.map((essay) => ({ id: essay.id, date: essay.writtenAt, percent: essay.percent, detail: `${formatScore(essay.totalScore)} de ${formatScore(essay.maxScore)}` }));
    const criterion = criteria.find((item) => item.name === selected) ?? null;
    const points = criterion ? criterion.points : totalPoints;
    const trend = criterion ? criterion.trend : trendOf(totalPoints.map((point) => point.percent));
    const color = VERDICT[trend.verdict].color;

    // Projeção: média das últimas (até 3) redações aplicada à nota máxima da mais recente.
    const last = essays.slice(0, 3);
    const projected = round1(last.reduce((sum, essay) => sum + essay.percent, 0) / last.length);
    const latestMax = essays[0].maxScore;
    const projectedPoints = round1((projected / 100) * latestMax);
    const best = essays.reduce((top, essay) => (essay.percent > top.percent ? essay : top), essays[0]);
    const gap = goal !== null ? round1(goal - projected) : null;

    const weakest = criteria[0];
    const strongest = criteria[criteria.length - 1];

    return (
        <div className="flex flex-col gap-4">
            <Card>
                <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <CardTitle>Evolução da nota</CardTitle>
                            <CardDescription>Cada ponto é uma redação, em % da nota máxima.</CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                value={selected}
                                onChange={(event) => setSelected(event.target.value)}
                                aria-label="O que mostrar no gráfico"
                                className="h-8 rounded-lg border border-input bg-foreground/4 px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                            >
                                <option value="__total">Nota total</option>
                                {criteria.map((item) => (
                                    <option key={item.name} value={item.name}>{item.name}</option>
                                ))}
                            </select>
                            <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                <Target className="size-4" aria-hidden /> Meta
                                <Input
                                    inputMode="numeric"
                                    value={goalRaw}
                                    placeholder="—"
                                    aria-label="Meta de nota em %"
                                    className="h-8 w-16 text-right tabular-nums"
                                    onChange={(event) => setGoalRaw(event.target.value.replace(/\D/g, "").slice(0, 3))}
                                />
                                %
                            </label>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                    <LineChart points={points} color={color} goal={goal} />
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <VerdictChip trend={trend} />
                        {trend.first !== null && trend.second !== null && (
                            <span>
                                Primeira metade <span className="font-medium tabular-nums text-foreground">{pct(trend.first)}</span> → segunda metade{" "}
                                <span className="font-medium tabular-nums" style={{ color }}>{pct(trend.second)}</span>
                            </span>
                        )}
                        {goal !== null && <span className="text-muted-foreground/80">· tracejado = sua meta</span>}
                    </div>
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-0.5 rounded-xl bg-foreground/5 px-3.5 py-3">
                    <span className="text-xs text-muted-foreground">Se a prova fosse hoje</span>
                    <span className={cn("text-xl font-semibold leading-tight tabular-nums", getLevel(projected).text)}>
                        ~{formatScore(projectedPoints)} <span className="text-sm font-normal text-muted-foreground">/ {formatScore(latestMax)}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">média das últimas {last.length} ({pct(projected)})</span>
                </div>
                <div className="flex flex-col gap-0.5 rounded-xl bg-foreground/5 px-3.5 py-3">
                    <span className="text-xs text-muted-foreground">Meta</span>
                    <span className="text-xl font-semibold leading-tight tabular-nums">{goal !== null ? pct(goal) : "—"}</span>
                    <span className="text-xs text-muted-foreground">
                        {gap === null ? "defina uma meta acima" : gap <= 0 ? `acima da meta em ${pct(Math.abs(gap))}` : `faltam ${pct(gap)} para a meta`}
                    </span>
                </div>
                <div className="flex flex-col gap-0.5 rounded-xl bg-foreground/5 px-3.5 py-3">
                    <span className="text-xs text-muted-foreground">Melhor nota</span>
                    <span className={cn("text-xl font-semibold leading-tight tabular-nums", getLevel(best.percent).text)}>{pct(best.percent)}</span>
                    <span className="text-xs text-muted-foreground">{formatDay(best.writtenAt)}</span>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Por critério</CardTitle>
                    <CardDescription>
                        Do mais fraco para o mais forte (média das redações). Clique em um critério para ver a evolução dele no gráfico.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <ul className="flex flex-col gap-1">
                        {criteria.map((item) => (
                            <CriterionRow key={item.name} item={item} goal={goal} active={selected === item.name} isWeakest={criteria.length > 1 && item === weakest} isStrongest={criteria.length > 1 && item === strongest} onSelect={() => setSelected(selected === item.name ? "__total" : item.name)} />
                        ))}
                    </ul>
                </CardContent>
            </Card>
        </div>
    );
}

function CriterionRow({ item, goal, active, isWeakest, isStrongest, onSelect }: { item: CriterionStat; goal: number | null; active: boolean; isWeakest: boolean; isStrongest: boolean; onSelect: () => void }) {
    const level = getLevel(item.average);
    return (
        <li>
            <button
                type="button"
                onClick={onSelect}
                aria-pressed={active}
                className={cn(
                    "flex w-full flex-col gap-1.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-foreground/6 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                    active && "bg-primary/10"
                )}
            >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                        <span className="truncate">{item.name}</span>
                        {isWeakest && <span className="shrink-0 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-medium text-red-600 dark:text-red-400">ponto mais fraco</span>}
                        {isStrongest && <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">mais forte</span>}
                    </span>
                    <span className="flex items-center gap-2 text-xs">
                        <VerdictChip trend={item.trend} />
                        <span className={cn("w-12 text-right text-sm font-semibold tabular-nums", level.text)}>{pct(item.average)}</span>
                    </span>
                </div>
                <div className="relative h-2 overflow-hidden rounded-full bg-foreground/10" role="img" aria-label={`${item.name}: média ${pct(item.average)}, última ${pct(item.latest)}`}>
                    <div className={cn("h-full rounded-full", level.bar)} style={{ width: `${round(item.average)}%` }} />
                    {goal !== null && <div aria-hidden className="absolute inset-y-0 w-0.5 bg-foreground/60" style={{ left: `${goal}%` }} />}
                </div>
                <p className="text-xs text-muted-foreground">
                    Última redação <span className="font-medium tabular-nums text-foreground">{pct(round1(item.latest))}</span> · {item.points.length} {item.points.length === 1 ? "redação" : "redações"}
                </p>
            </button>
        </li>
    );
}
