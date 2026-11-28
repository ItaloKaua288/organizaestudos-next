import { cn } from "@/lib/utils";
import { formatPercent } from "./performance-utils";

// Arredonda para o servidor e o navegador gerarem exatamente o mesmo estilo (evita erro de hidratação).
const round = (value: number) => Math.round(value * 100) / 100;
const pct = (value: number, total: number) => (total > 0 ? round(Math.min(100, Math.max(0, (value / total) * 100))) : 0);
const number = new Intl.NumberFormat("pt-BR");

/**
 * Régua de acertos: a faixa provável, o valor esperado, o ritmo recente e a nota de corte numa mesma linha.
 * O eixo começa perto dos valores (não em zero) para a faixa não virar um risquinho.
 */
export function ScoreRuler({
    examSize,
    low,
    high,
    expected,
    recent,
    cutoff,
}: {
    examSize: number;
    low: number;
    high: number;
    expected: number;
    recent: number | null;
    cutoff: number | null;
}) {
    const reference = [low, expected, ...(recent !== null ? [recent] : []), ...(cutoff !== null ? [cutoff] : [])];
    const axisMin = Math.max(0, Math.floor(Math.min(...reference) - examSize * 0.15));
    const span = Math.max(1, examSize - axisMin);
    const at = (value: number) => round(Math.min(100, Math.max(0, ((value - axisMin) / span) * 100)));
    const passing = cutoff !== null ? expected >= cutoff : null;

    return (
        <div className="space-y-1.5" role="img" aria-label={`Faixa provável de ${low} a ${high} acertos${cutoff !== null ? `, nota de corte ${cutoff}` : ""}`}>
            <div className="relative h-11">
                {/* Trilho */}
                <div className="absolute inset-x-0 top-4 h-2.5 rounded-full bg-foreground/10" />
                {/* Zona acima do corte */}
                {cutoff !== null && (
                    <div className="absolute top-4 h-2.5 rounded-r-full bg-emerald-500/20" style={{ left: `${at(cutoff)}%`, right: 0 }} />
                )}
                {/* Faixa provável */}
                <div className="absolute top-4 h-2.5 rounded-full bg-primary/40" style={{ left: `${at(low)}%`, width: `${Math.max(1.5, at(high) - at(low))}%` }} />
                {/* Ritmo dos últimos 14 dias */}
                {recent !== null && (
                    <div className="absolute top-3.5 h-3.5 w-0.5 -translate-x-1/2 rounded bg-foreground/50" style={{ left: `${at(recent)}%` }} title={`Últimos 14 dias: ${recent}`} />
                )}
                {/* Esperado */}
                <div className="absolute top-3 h-4.5 w-4.5 -translate-x-1/2 rounded-full border-2 border-background bg-primary" style={{ left: `${at(expected)}%` }} title={`Esperado: ${expected}`} />
                <span className="absolute top-0 -translate-x-1/2 text-xs font-semibold tabular-nums" style={{ left: `${at(expected)}%` }}>
                    {expected}
                </span>
                {/* Corte */}
                {cutoff !== null && (
                    <>
                        <div className="absolute top-2.5 h-5.5 w-0.5 -translate-x-1/2 bg-amber-500" style={{ left: `${at(cutoff)}%` }} />
                        <span className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap text-[10px] text-amber-600 dark:text-amber-400" style={{ left: `${at(cutoff)}%` }}>
                            corte {cutoff}
                        </span>
                    </>
                )}
            </div>
            <div className="flex justify-between text-[10px] tabular-nums text-muted-foreground">
                <span>{axisMin}</span>
                <span className="flex items-center gap-3">
                    <span className="flex items-center gap-1"><span aria-hidden className="h-2 w-2 rounded-full bg-primary" /> esperado</span>
                    <span className="flex items-center gap-1"><span aria-hidden className="h-2 w-4 rounded-full bg-primary/40" /> faixa provável</span>
                    {recent !== null && <span className="flex items-center gap-1"><span aria-hidden className="h-2.5 w-0.5 bg-foreground/50" /> 14 dias</span>}
                </span>
                <span>{examSize}</span>
            </div>
            {passing !== null && (
                <p className={cn("text-xs", passing ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>
                    {passing ? "O esperado está acima da nota de corte." : "O esperado está abaixo da nota de corte."}
                </p>
            )}
        </div>
    );
}

/** Barra de progresso até a prova: o que você já fez e o que a projeção soma até o dia da prova. */
export function ProgressToExam({ done, projected, daysLeft }: { done: number; projected: number; daysLeft: number }) {
    const donePercent = pct(done, projected);
    return (
        <div className="space-y-1.5" role="img" aria-label={`${number.format(done)} questões feitas de ${number.format(projected)} projetadas até a prova`}>
            <div className="flex h-3 overflow-hidden rounded-full bg-foreground/10">
                <div className="h-full bg-primary" style={{ width: `${donePercent}%` }} />
                <div
                    className="h-full flex-1 bg-primary/25"
                    style={{ backgroundImage: "repeating-linear-gradient(135deg, transparent 0 4px, color-mix(in oklab, var(--color-primary) 35%, transparent) 4px 6px)" }}
                />
            </div>
            <div className="flex justify-between text-[11px] text-muted-foreground">
                <span><span className="font-semibold tabular-nums text-foreground">{number.format(done)}</span> feitas ({Math.round(donePercent)}%)</span>
                <span>faltam {daysLeft} {daysLeft === 1 ? "dia" : "dias"} · <span className="font-semibold tabular-nums text-foreground">+{number.format(projected - done)}</span></span>
            </div>
        </div>
    );
}

// logaritmo do fatorial, acumulado, para calcular a binomial sem estourar números grandes
const logFactorials = (n: number) => {
    const out = [0];
    for (let i = 1; i <= n; i++) out.push(out[i - 1] + Math.log(i));
    return out;
};

/** Probabilidade de cada número de acertos (binomial) para uma prova de `n` questões com acerto `p`. */
function hitsDistribution(n: number, p: number) {
    const safeP = Math.min(0.9999, Math.max(0.0001, p));
    const lf = logFactorials(n);
    return Array.from({ length: n + 1 }, (_, k) =>
        Math.exp(lf[n] - lf[k] - lf[n - k] + k * Math.log(safeP) + (n - k) * Math.log(1 - safeP))
    );
}

/** Histograma dos resultados possíveis na prova. As barras a partir da nota de corte ficam destacadas. */
export function HitsDistribution({ examSize, p, cutoff }: { examSize: number; p: number; cutoff: number | null }) {
    const pmf = hitsDistribution(examSize, p);
    const mean = examSize * p;
    const sd = Math.sqrt(examSize * p * (1 - p));
    const from = Math.max(0, Math.floor(mean - 3.5 * sd));
    const to = Math.min(examSize, Math.ceil(mean + 3.5 * sd));
    // Garante que a nota de corte apareça no gráfico, mesmo longe do esperado.
    const start = cutoff !== null ? Math.min(from, cutoff) : from;
    const end = cutoff !== null ? Math.max(to, cutoff) : to;
    const bars = Array.from({ length: end - start + 1 }, (_, i) => ({ hits: start + i, probability: pmf[start + i] ?? 0 }));
    const max = Math.max(...bars.map((bar) => bar.probability), 0.0001);
    const expected = Math.round(mean);

    return (
        <div className="space-y-1.5" role="img" aria-label={`Distribuição dos acertos possíveis, de ${start} a ${end}, centrada em ${expected}`}>
            <div className="flex h-24 items-end gap-px">
                {bars.map((bar) => {
                    const above = cutoff === null || bar.hits >= cutoff;
                    return (
                        <div
                            key={bar.hits}
                            title={`${bar.hits} acertos: ${formatPercent(Math.round(bar.probability * 1000) / 10)}`}
                            className={cn(
                                "min-w-px flex-1 rounded-t-sm",
                                above ? "bg-primary/70" : "bg-foreground/20",
                                bar.hits === expected && above && "bg-primary"
                            )}
                            style={{ height: `${round(Math.max(2, (bar.probability / max) * 100))}%` }}
                        />
                    );
                })}
            </div>
            <div className="flex justify-between text-[10px] tabular-nums text-muted-foreground">
                <span>{start}</span>
                <span>acertos possíveis na prova</span>
                <span>{end}</span>
            </div>
            {cutoff !== null && (
                <p className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1"><span aria-hidden className="h-2 w-2 rounded-sm bg-primary/70" /> passa (≥ {cutoff})</span>
                    <span className="flex items-center gap-1"><span aria-hidden className="h-2 w-2 rounded-sm bg-foreground/20" /> não passa</span>
                </p>
            )}
        </div>
    );
}

/** Faixa única com o peso de cada matéria na prova, em cores. */
export function CompositionBar({ items }: { items: { id: string; title: string; color: string; questions: number }[] }) {
    const total = items.reduce((sum, item) => sum + item.questions, 0);
    if (total <= 0) return null;
    return (
        <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Peso de cada matéria na prova">
            {items
                .filter((item) => item.questions > 0)
                .map((item) => (
                    <div key={item.id} title={`${item.title}: ${item.questions} questões (${Math.round((item.questions / total) * 100)}%)`} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${round((item.questions / total) * 100)}%`, backgroundColor: item.color }} />
                ))}
        </div>
    );
}

/** Barra de uma matéria: parte colorida são os acertos esperados, parte apagada os erros esperados. */
export function HitsBar({ questions, expected, color, scaleMax }: { questions: number; expected: number; color: string; scaleMax: number }) {
    return (
        <div className="h-2.5 rounded-full bg-transparent" style={{ width: `${pct(questions, scaleMax)}%`, minWidth: questions > 0 ? 6 : 0 }}>
            <div className="flex h-full overflow-hidden rounded-full bg-foreground/15">
                <div className="h-full rounded-full" style={{ width: `${pct(expected, questions)}%`, backgroundColor: color }} />
            </div>
        </div>
    );
}

/** Barras horizontais: total de questões até a prova em cada ritmo diário, com a meta marcada. */
export function PaceBars({
    rows,
    done,
    goal,
}: {
    rows: { rate: number; total: number; current: boolean }[];
    done: number;
    goal: number | null;
}) {
    const max = Math.max(...rows.map((row) => row.total), goal ?? 0, 1);
    return (
        <div className="space-y-2">
            <div className="relative space-y-2">
                {rows.map((row) => (
                    <div key={row.rate} className="grid grid-cols-[4.5rem_minmax(0,1fr)_4rem] items-center gap-2 text-sm">
                        <span className={cn("tabular-nums", row.current ? "font-semibold text-primary" : "text-muted-foreground")}>{row.rate}/dia</span>
                        <div className="flex h-4 overflow-hidden rounded-full bg-foreground/8" title={`${number.format(row.total)} questões até a prova`}>
                            <div className={cn("h-full", row.current ? "bg-primary" : "bg-primary/45")} style={{ width: `${pct(done, max)}%` }} />
                            <div
                                className={cn("h-full", row.current ? "bg-primary/60" : "bg-primary/25")}
                                style={{ width: `${pct(row.total - done, max)}%` }}
                            />
                        </div>
                        <span className={cn("text-right tabular-nums", row.current && "font-semibold text-primary")}>{number.format(row.total)}</span>
                    </div>
                ))}
                {goal !== null && goal > 0 && (
                    <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[4.5rem] right-[4rem]">
                        <div className="absolute inset-y-0 border-l-2 border-dashed border-amber-500" style={{ left: `${pct(goal, max)}%` }} />
                    </div>
                )}
            </div>
            <p className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1"><span aria-hidden className="h-2 w-3 rounded-sm bg-primary/70" /> já feitas</span>
                <span className="flex items-center gap-1"><span aria-hidden className="h-2 w-3 rounded-sm bg-primary/30" /> até a prova</span>
                {goal !== null && goal > 0 && <span className="flex items-center gap-1"><span aria-hidden className="h-3 border-l-2 border-dashed border-amber-500" /> sua meta ({number.format(goal)})</span>}
            </p>
        </div>
    );
}
