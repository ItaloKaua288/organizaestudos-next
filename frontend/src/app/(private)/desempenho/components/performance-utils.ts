export type Level = {
    label: "Fraco" | "Regular" | "Forte";
    /** Cor do texto (o percentual sempre aparece junto do rótulo, nunca só a cor). */
    text: string;
    bar: string;
    stroke: string;
};

/**
 * Faixas de desempenho a partir da meta de acerto: da meta para cima é forte, até 19 pontos abaixo dela é regular,
 * e 20 pontos ou mais abaixo é fraco. Com a meta padrão (80%): fraco abaixo de 60%, regular de 60% a 79%.
 */
export const DEFAULT_TARGET = 80;
export const TARGET_MIN = 60;
export const TARGET_MAX = 100;
export const TARGET_PRESETS = [70, 80, 85, 90, 95];
const WEAK_GAP = 20;

export const weakBelowOf = (target: number) => target - WEAK_GAP;

export function getLevel(percent: number, target: number = DEFAULT_TARGET): Level {
    if (percent < weakBelowOf(target)) {
        return { label: "Fraco", text: "text-red-600 dark:text-red-400", bar: "bg-red-500", stroke: "stroke-red-500" };
    }
    if (percent < target) {
        return { label: "Regular", text: "text-amber-600 dark:text-amber-400", bar: "bg-amber-500", stroke: "stroke-amber-500" };
    }
    return { label: "Forte", text: "text-primary dark:primary", bar: "bg-primary", stroke: "stroke-primary" };
}

export const formatPercent = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)}%`;

// Mais fracos primeiro; quem ainda não tem questões vai para o fim.
export const weakestFirst = <T extends { total: number; percent: number }>(a: T, b: T) => {
    if ((a.total === 0) !== (b.total === 0)) return a.total === 0 ? 1 : -1;
    return a.percent - b.percent;
};

// Assuntos só entram na lista de pontos fracos com uma amostra mínima, para 1 erro em 1 questão não virar alarme.
export const WEAK_MIN_QUESTIONS = 5;
export const WEAK_LIMIT = 8;

export const TIMEZONE = "America/Sao_Paulo";

export const formatDay = (value: string) =>
    new Date(value).toLocaleDateString("pt-BR", { timeZone: TIMEZONE, day: "2-digit", month: "2-digit" });

export const formatDateTime = (value: string) =>
    new Date(value).toLocaleString("pt-BR", { timeZone: TIMEZONE, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// Assuntos com menos questões que isso mostram o aviso "amostra pequena": o % ainda oscila muito.
export const SMALL_SAMPLE_BELOW = WEAK_MIN_QUESTIONS;

export type SubjectSort = "weakest" | "strongest" | "volume" | "name";

export const SUBJECT_SORTS: { key: SubjectSort; label: string }[] = [
    { key: "weakest", label: "Mais fracas primeiro" },
    { key: "strongest", label: "Mais fortes primeiro" },
    { key: "volume", label: "Mais questões" },
    { key: "name", label: "Ordem alfabética" },
];

type Sortable = { title: string; total: number; percent: number };

export function sortComparator(sort: SubjectSort) {
    return <T extends Sortable>(a: T, b: T) => {
        if (sort === "weakest") return weakestFirst(a, b);
        if (sort === "name") return a.title.localeCompare(b.title, "pt-BR");
        if (sort === "volume") return b.total - a.total;
        // strongest: quem não tem questões continua no fim
        if ((a.total === 0) !== (b.total === 0)) return a.total === 0 ? 1 : -1;
        return b.percent - a.percent;
    };
}

/** Minúsculas e sem acento, para a busca achar "Matematica" ao digitar "matemática". */
export const normalizeText = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const DAY_MS = 86_400_000;
// Contas de data em UTC puro sobre strings AAAA-MM-DD (as mesmas usadas pela API), sem depender do fuso do navegador.
const addDays = (day: string, amount: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + amount * DAY_MS).toISOString().slice(0, 10);
const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

type DailyLike = { date: string; total: number; correct: number };

export type PeriodTotals = { total: number; correct: number; percent: number | null };

export type ActivitySummary = {
    todayTotal: number;
    last7Total: number;
    /** Dias seguidos com questões. Não zera enquanto hoje ainda não tem registro: conta a partir de ontem. */
    streak: number;
    thisWeek: PeriodTotals;
    previousWeek: PeriodTotals;
};

/** Resumo de atividade a partir da evolução diária. Semanas de segunda a domingo, como no gráfico. */
export function summarizeActivity(today: string, daily: DailyLike[]): ActivitySummary {
    const byDate = new Map(daily.map((point) => [point.date, point]));

    const sumRange = (from: string, to: string): PeriodTotals => {
        let total = 0;
        let correct = 0;
        for (const point of daily) {
            if (point.date >= from && point.date <= to) {
                total += point.total;
                correct += point.correct;
            }
        }
        return { total, correct, percent: total > 0 ? Math.round((correct / total) * 1000) / 10 : null };
    };

    const monday = mondayOf(today);
    const thisWeek = sumRange(monday, today);
    const previousWeek = sumRange(addDays(monday, -7), addDays(monday, -1));

    let streak = 0;
    let cursor = (byDate.get(today)?.total ?? 0) > 0 ? today : addDays(today, -1);
    while ((byDate.get(cursor)?.total ?? 0) > 0) {
        streak++;
        cursor = addDays(cursor, -1);
    }

    return {
        todayTotal: byDate.get(today)?.total ?? 0,
        last7Total: sumRange(addDays(today, -6), today).total,
        streak,
        thisWeek,
        previousWeek,
    };
}

// Assunto praticado, mas sem questões há tantos dias, entra na aba "Parados".
export const STALE_AFTER_DAYS = 14;

/** Dias inteiros entre a data do último registro (fuso de São Paulo) e hoje (AAAA-MM-DD). */
export function daysSince(today: string, iso: string | null): number | null {
    if (!iso) return null;
    const date = new Date(iso);
    if (isNaN(date.getTime())) return null;
    const day = date.toLocaleDateString("en-CA", { timeZone: TIMEZONE });
    return Math.round((new Date(`${today}T00:00:00Z`).getTime() - new Date(`${day}T00:00:00Z`).getTime()) / 86_400_000);
}

/** Diferença entre dois percentuais, em pontos percentuais: "1,5%". Não confundir com variação relativa. */
export const formatPoints = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)}%`;

/** % de acerto com uma casa decimal (0 quando não há questões). */
export const percentOf = (correct: number, total: number) => (total > 0 ? Math.round((correct / total) * 1000) / 10 : 0);

/** Janela (em dias) usada para medir o ritmo de questões. */
export const PACE_WINDOW_DAYS = 14;

export type ExamProjection =
    | { status: "none" }
    | { status: "passed"; examDate: string }
    | {
          status: "ok";
          examDate: string;
          daysLeft: number;
          /** Questões por dia na janela de ritmo. */
          perDay: number;
          /** Dias usados na média (menor que a janela quando o usuário começou há pouco). */
          windowDays: number;
          /** % de acerto na janela de ritmo, null sem questões. */
          windowPercent: number | null;
          /** Total feito até hoje + ritmo atual vezes os dias que faltam. */
          projectedTotal: number;
      };

/** Projeta quantas questões você terá feito até a prova se mantiver o ritmo dos últimos dias. */
export function projectToExam(today: string, examDate: string | null, daily: DailyLike[], doneTotal: number): ExamProjection {
    if (!examDate) return { status: "none" };

    const exam = examDate.slice(0, 10);
    const daysLeft = Math.round((new Date(`${exam}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / DAY_MS);
    if (daysLeft < 0) return { status: "passed", examDate: exam };

    // Quem começou há menos de 14 dias não é penalizado pelos dias anteriores ao primeiro registro.
    const first = daily[0]?.date ?? today;
    const sinceFirst = Math.round((new Date(`${today}T00:00:00Z`).getTime() - new Date(`${first}T00:00:00Z`).getTime()) / DAY_MS) + 1;
    const windowDays = Math.max(1, Math.min(PACE_WINDOW_DAYS, sinceFirst));
    const from = addDays(today, -(windowDays - 1));

    let total = 0;
    let correct = 0;
    for (const point of daily) {
        if (point.date >= from && point.date <= today) {
            total += point.total;
            correct += point.correct;
        }
    }

    const perDay = total / windowDays;
    return {
        status: "ok",
        examDate: exam,
        daysLeft,
        perDay,
        windowDays,
        windowPercent: total > 0 ? Math.round((correct / total) * 1000) / 10 : null,
        projectedTotal: Math.round(doneTotal + perDay * daysLeft),
    };
}

export const EXAM_SIZE_DEFAULT = 100;
export const EXAM_SIZE_MIN = 1;
export const EXAM_SIZE_MAX = 500;

export type ExamScoreEstimate = {
    /** % de acerto usado na conta. */
    percent: number;
    /** Acertos esperados: % de acerto vezes o número de questões da prova, arredondado. */
    expected: number;
    /** Faixa provável (95% de confiança), considerando que poucas questões feitas dão uma estimativa menos firme. */
    low: number;
    high: number;
};

/**
 * Estima os acertos numa prova de `examQuestions` questões a partir de `correct` acertos em `total` questões.
 * A faixa usa o intervalo de Wilson (95%): quanto mais questões você fez, mais estreita ela fica.
 */
export function estimateExamScore(correct: number, total: number, examQuestions: number): ExamScoreEstimate | null {
    if (total <= 0 || examQuestions <= 0) return null;

    const p = correct / total;
    const z = 1.96;
    const z2 = z * z;
    const denominator = 1 + z2 / total;
    const center = (p + z2 / (2 * total)) / denominator;
    const margin = (z * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total * total))) / denominator;

    return {
        percent: Math.round(p * 1000) / 10,
        expected: Math.round(p * examQuestions),
        low: Math.max(0, Math.floor((center - margin) * examQuestions)),
        high: Math.min(examQuestions, Math.ceil((center + margin) * examQuestions)),
    };
}

/** Questões e % de acerto dos últimos `days` dias (contando hoje). */
export function recentAccuracy(today: string, daily: DailyLike[], days: number = PACE_WINDOW_DAYS) {
    const from = addDays(today, -(days - 1));
    let total = 0;
    let correct = 0;
    for (const point of daily) {
        if (point.date >= from && point.date <= today) {
            total += point.total;
            correct += point.correct;
        }
    }
    return { total, correct };
}

/** Divide `total` em `parts` partes inteiras o mais iguais possível (as primeiras recebem o resto). */
export function evenSplit(total: number, parts: number): number[] {
    if (parts <= 0) return [];
    const base = Math.floor(total / parts);
    const remainder = total - base * parts;
    return Array.from({ length: parts }, (_, index) => base + (index < remainder ? 1 : 0));
}

// Função de erro (aproximação de Abramowitz e Stegun) para a distribuição normal.
function erf(x: number) {
    const sign = x < 0 ? -1 : 1;
    const t = 1 / (1 + 0.3275911 * Math.abs(x));
    const poly = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
    return sign * (1 - poly * Math.exp(-x * x));
}

/**
 * Chance aproximada de fazer pelo menos `cutoff` acertos numa prova de `examQuestions` questões, se a chance de
 * acertar cada questão for `p` (0 a 1). Usa a aproximação normal da binomial com correção de continuidade.
 */
export function chanceToReach(cutoff: number, examQuestions: number, p: number): number {
    if (cutoff <= 0) return 1;
    if (cutoff > examQuestions) return 0;
    const mean = examQuestions * p;
    const sd = Math.sqrt(examQuestions * p * (1 - p));
    if (sd === 0) return mean >= cutoff ? 1 : 0;
    const z = (cutoff - 0.5 - mean) / sd;
    return Math.min(1, Math.max(0, 0.5 * (1 - erf(z / Math.SQRT2))));
}
