import { cn } from "@/lib/utils";
import type { QuestionRecentLog, QuestionSubjectDailyPoint } from "@/types/question";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { TIMEZONE, formatPercent } from "./performance-utils";

const DAY_MS = 86_400_000;
const parse = (day: string) => new Date(`${day}T00:00:00Z`);
const addDays = (day: string, amount: number) => new Date(parse(day).getTime() + amount * DAY_MS).toISOString().slice(0, 10);
const mondayOf = (day: string) => addDays(day, -((parse(day).getUTCDay() + 6) % 7));
const round = (value: number) => Math.round(value * 100) / 100;
const round1 = (value: number) => Math.round(value * 10) / 10;

// ---------- Matérias ----------

export type SubjectInsight = {
    /** % de acerto por semana (mais antiga primeiro); null nas semanas sem questões. */
    weekly: (number | null)[];
    /** Pontos de diferença entre os últimos 14 dias e os 14 anteriores; null se houver poucas questões. */
    trend: number | null;
};

const TREND_MIN_QUESTIONS = 10;
const WEEKS = 8;

/** Mini-série semanal e tendência de cada matéria, calculadas da evolução diária por matéria. */
export function buildSubjectInsights(today: string, points: QuestionSubjectDailyPoint[]): Map<string, SubjectInsight> {
    const bySubject = new Map<string, QuestionSubjectDailyPoint[]>();
    for (const point of points) {
        const list = bySubject.get(point.subjectId);
        if (list) list.push(point);
        else bySubject.set(point.subjectId, [point]);
    }

    const firstMonday = addDays(mondayOf(today), -(WEEKS - 1) * 7);
    const recentFrom = addDays(today, -13);
    const previousFrom = addDays(today, -27);
    const previousTo = addDays(today, -14);

    const result = new Map<string, SubjectInsight>();
    for (const [subjectId, list] of bySubject) {
        const totals = new Array(WEEKS).fill(0) as number[];
        const corrects = new Array(WEEKS).fill(0) as number[];
        const window = { recent: [0, 0], previous: [0, 0] };

        for (const point of list) {
            const week = Math.floor((parse(point.date).getTime() - parse(firstMonday).getTime()) / (7 * DAY_MS));
            if (week >= 0 && week < WEEKS) {
                totals[week] += point.total;
                corrects[week] += point.correct;
            }
            if (point.date >= recentFrom && point.date <= today) {
                window.recent[0] += point.total;
                window.recent[1] += point.correct;
            } else if (point.date >= previousFrom && point.date <= previousTo) {
                window.previous[0] += point.total;
                window.previous[1] += point.correct;
            }
        }

        const enough = window.recent[0] >= TREND_MIN_QUESTIONS && window.previous[0] >= TREND_MIN_QUESTIONS;
        result.set(subjectId, {
            weekly: totals.map((total, i) => (total > 0 ? round1((corrects[i] / total) * 100) : null)),
            trend: enough ? round1((window.recent[1] / window.recent[0]) * 100 - (window.previous[1] / window.previous[0]) * 100) : null,
        });
    }
    return result;
}

/** Linha mini com a evolução semanal. Precisa de pelo menos duas semanas com questões. */
export function Sparkline({ values, color }: { values: (number | null)[]; color: string }) {
    const known = values.map((value, index) => ({ value, index })).filter((point): point is { value: number; index: number } => point.value !== null);
    if (known.length < 2) return null;

    const width = 72;
    const height = 22;
    const min = Math.min(...known.map((point) => point.value));
    const max = Math.max(...known.map((point) => point.value));
    const range = Math.max(max - min, 4); // evita que variações minúsculas virem montanhas
    const x = (index: number) => round((index / (values.length - 1)) * (width - 4) + 2);
    const y = (value: number) => round(height - 3 - ((value - min) / range) * (height - 6));
    const last = known[known.length - 1];

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-5.5 w-18 shrink-0"
            role="img"
            aria-label={`Evolução semanal: de ${formatPercent(known[0].value)} para ${formatPercent(last.value)}`}
        >
            <polyline
                points={known.map((point) => `${x(point.index)},${y(point.value)}`).join(" ")}
                fill="none"
                stroke={color}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle cx={x(last.index)} cy={y(last.value)} r={2.5} fill={color} />
        </svg>
    );
}

/** Seta com a diferença do acerto nos últimos 14 dias contra os 14 anteriores. */
export function TrendChip({ trend }: { trend: number | null }) {
    if (trend === null) return null;
    if (Math.abs(trend) < 0.5) {
        return <span className="shrink-0 text-xs text-muted-foreground" title="Últimos 14 dias contra os 14 anteriores">estável</span>;
    }
    const up = trend > 0;
    const Icon = up ? ArrowUpRight : ArrowDownRight;
    return (
        <span
            className={cn("flex shrink-0 items-center text-xs font-medium tabular-nums", up ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}
            title="Últimos 14 dias contra os 14 anteriores"
        >
            <Icon className="h-3.5 w-3.5" />
            {up ? "+" : ""}{String(Math.abs(trend)).replace(".", ",")}
        </span>
    );
}

/**
 * Barra com o eixo começando em `axisMin` (não em zero), para diferenças de 88% e 96% aparecerem.
 * A linha vertical é a meta; as divisões fracas marcam cada 10 pontos.
 */
export function ZoomBar({ percent, color, axisMin, target, label }: { percent: number; color: string; axisMin: number; target: number; label: string }) {
    const span = Math.max(1, 100 - axisMin);
    const at = (value: number) => round(Math.min(100, Math.max(0, ((value - axisMin) / span) * 100)));
    const ticks: number[] = [];
    for (let tick = Math.ceil((axisMin + 1) / 10) * 10; tick < 100; tick += 10) ticks.push(tick);

    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={axisMin}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="relative h-2.5 w-full overflow-hidden rounded-full bg-foreground/10"
        >
            <div className="h-full rounded-full" style={{ width: `${at(percent)}%`, backgroundColor: color }} />
            {ticks.map((tick) => (
                <div key={tick} aria-hidden className="absolute inset-y-0 w-px bg-background/40" style={{ left: `${at(tick)}%` }} />
            ))}
            {target >= axisMin && <div aria-hidden className="absolute inset-y-0 w-0.5 bg-foreground/80" style={{ left: `${at(target)}%` }} title={`Meta: ${target}%`} />}
        </div>
    );
}

/** Menor valor da escala das barras: perto dos dados, em múltiplos de 10, para o contraste aparecer. */
export function axisMinFor(percents: number[], target: number): number {
    if (percents.length === 0) return 0;
    const lowest = Math.min(...percents, target);
    const min = Math.floor((lowest - 5) / 10) * 10;
    return Math.max(0, min);
}

// ---------- Registros recentes ----------

export type RecentGroup = { day: string; label: string; total: number; correct: number; logs: QuestionRecentLog[] };

const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
const weekdayShort = (day: string) => ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][parse(day).getUTCDay()];

/** Agrupa os registros por dia (já vêm do mais novo para o mais antigo) com os totais de cada dia. */
export function groupRecentByDay(today: string, logs: QuestionRecentLog[]): RecentGroup[] {
    const yesterday = addDays(today, -1);
    const groups: RecentGroup[] = [];
    for (const log of logs) {
        const day = dayOf(log.answeredAt);
        let group = groups[groups.length - 1];
        if (!group || group.day !== day) {
            const label = day === today ? "Hoje" : day === yesterday ? "Ontem" : `${weekdayShort(day)}, ${day.slice(8, 10)}/${day.slice(5, 7)}`;
            group = { day, label, total: 0, correct: 0, logs: [] };
            groups.push(group);
        }
        group.total += log.total;
        group.correct += log.correct;
        group.logs.push(log);
    }
    return groups;
}

export const formatTime = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit" });

/** Barrinha de um registro: verde para acertos, vermelho para erros. */
export function HitsMiniBar({ correct, total }: { correct: number; total: number }) {
    const percent = total > 0 ? round((correct / total) * 100) : 0;
    return (
        <div className="flex h-1.5 w-14 overflow-hidden rounded-full bg-red-500/60" role="img" aria-label={`${correct} acertos e ${total - correct} erros`}>
            <div className="h-full bg-emerald-500" style={{ width: `${percent}%` }} />
        </div>
    );
}
