import { Essay } from "@/types/essay";

/** Diferença (em % da nota máxima) abaixo da qual a nota é considerada estável. */
export const STABLE_BAND = 3;
/** Quantidade mínima de redações para avaliar a tendência. */
export const MIN_ESSAYS_FOR_TREND = 3;

export type Verdict = "up" | "down" | "stable" | "few";

const round1 = (value: number) => Math.round(value * 10) / 10;
const mean = (values: number[]) => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);

/** Da mais antiga para a mais recente (a API devolve o contrário). */
export const chronological = (essays: Essay[]) => [...essays].reverse();

export type Trend = { verdict: Verdict; first: number | null; second: number | null; delta: number | null };

/** Compara a média da primeira metade com a da segunda metade (a redação do meio, se houver, fica de fora). */
export function trendOf(percents: number[]): Trend {
    if (percents.length < MIN_ESSAYS_FOR_TREND) return { verdict: "few", first: null, second: null, delta: null };
    const half = Math.floor(percents.length / 2);
    const first = mean(percents.slice(0, half));
    const second = mean(percents.slice(percents.length - half));
    const delta = round1(second - first);
    return { verdict: delta >= STABLE_BAND ? "up" : delta <= -STABLE_BAND ? "down" : "stable", first: round1(first), second: round1(second), delta };
}

export type SeriesPoint = { id: string; date: string; percent: number; detail: string };

export type CriterionStat = {
    name: string;
    points: SeriesPoint[];
    latest: number;
    average: number;
    trend: Trend;
};

const percentOf = (score: number, max: number) => (max > 0 ? Math.round((score / max) * 10000) / 100 : 0);

/** Estatísticas por critério (casando pelo nome), do mais fraco para o mais forte. */
export function criterionStats(essays: Essay[]): CriterionStat[] {
    const names: string[] = [];
    const series = new Map<string, SeriesPoint[]>();

    for (const essay of chronological(essays)) {
        for (const criterion of essay.criteria) {
            if (!series.has(criterion.name)) {
                series.set(criterion.name, []);
                names.push(criterion.name);
            }
            series.get(criterion.name)!.push({
                id: essay.id,
                date: essay.writtenAt,
                percent: percentOf(criterion.score, criterion.max),
                detail: `${criterion.score} de ${criterion.max}`,
            });
        }
    }

    return names
        .map((name) => {
            const points = series.get(name)!;
            const percents = points.map((point) => point.percent);
            return { name, points, latest: percents[percents.length - 1], average: round1(mean(percents)), trend: trendOf(percents) };
        })
        .sort((a, b) => a.average - b.average);
}

export type ErrorStat = { name: string; count: number; recent: number };

/** Erros marcados, do mais frequente para o menos. `recent` = quantas das últimas 3 redações tiveram o erro. */
export function errorStats(essays: Essay[]): ErrorStat[] {
    const counts = new Map<string, ErrorStat>();
    const labels = new Map<string, string>();
    const recentIds = new Set(essays.slice(0, 3).map((essay) => essay.id));

    for (const essay of essays) {
        for (const error of essay.errors) {
            const key = error.toLowerCase();
            if (!labels.has(key)) labels.set(key, error);
            const stat = counts.get(key) ?? { name: labels.get(key)!, count: 0, recent: 0 };
            stat.count += 1;
            if (recentIds.has(essay.id)) stat.recent += 1;
            counts.set(key, stat);
        }
    }

    return [...counts.values()].sort((a, b) => b.count - a.count || b.recent - a.recent || a.name.localeCompare(b.name));
}
