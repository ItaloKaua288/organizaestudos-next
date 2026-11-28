"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { QuestionStats } from "@/types/question";
import { Gauge, ListOrdered, ShieldCheck } from "lucide-react";
import { useMemo } from "react";
import { useLocalSetting } from "./local-setting";
import { CompositionBar, HitsBar, HitsDistribution, PaceBars } from "./exam-visuals";
import { chanceToReach, evenSplit, formatPercent, getLevel, type ExamProjection } from "./performance-utils";

type ExamExtrasProps = {
    stats: QuestionStats;
    examSize: number;
    target: number;
    projection: ExamProjection;
};

const PACE_SCENARIOS = [30, 50, 75, 100, 150];

/** Lê um número inteiro positivo de um campo de texto; vazio ou inválido vira null. */
const toCount = (raw: string, max: number) => {
    const value = Number(raw);
    return raw !== "" && Number.isInteger(value) && value >= 0 && value <= max ? value : null;
};

/** Cartões extras da aba Prova: nota de corte, distribuição por matéria e cenários de ritmo. */
export function ExamExtras({ stats, examSize, target, projection }: ExamExtrasProps) {
    const [cutoffRaw, setCutoffRaw] = useLocalSetting("desempenho-cutoff");
    const [goalRaw, setGoalRaw] = useLocalSetting("desempenho-question-goal");
    const [distributionRaw, setDistributionRaw] = useLocalSetting("desempenho-exam-distribution", "{}");

    const subjects = stats.subjects;
    const overallPercent = stats.overall.total > 0 ? (stats.overall.correct / stats.overall.total) * 100 : 0;

    // Questões de cada matéria na prova: o valor digitado, ou uma divisão igual entre as matérias.
    const stored = useMemo<Record<string, number>>(() => {
        try {
            const parsed = JSON.parse(distributionRaw);
            return parsed && typeof parsed === "object" ? parsed : {};
        } catch {
            return {};
        }
    }, [distributionRaw]);

    const evenShares = evenSplit(examSize, subjects.length);
    const rows = subjects.map((subject, index) => {
        const questions = Number.isFinite(stored[subject.id]) ? stored[subject.id] : evenShares[index];
        const hasData = subject.total > 0;
        // Matéria sem questões feitas usa o acerto geral, para o total não ficar subestimado.
        const percent = hasData ? subject.percent : overallPercent;
        return { subject, questions, hasData, percent, expected: (percent / 100) * questions };
    });

    const maxQuestions = Math.max(1, ...rows.map((row) => row.questions));
    // Matéria onde se espera perder mais questões: é onde melhorar rende mais pontos.
    const mostToGain = rows.reduce<(typeof rows)[number] | null>((best, row) => {
        const misses = row.questions - row.expected;
        return misses > 0.5 && (!best || misses > best.questions - best.expected) ? row : best;
    }, null);

    const distributed = rows.reduce((sum, row) => sum + row.questions, 0);
    const expectedTotal = rows.reduce((sum, row) => sum + row.expected, 0);
    const weightedPercent = distributed > 0 ? (expectedTotal / distributed) * 100 : overallPercent;
    const isCustom = Object.keys(stored).length > 0;

    const setQuestions = (subjectId: string, raw: string) => {
        const value = toCount(raw, examSize);
        const next = { ...stored };
        if (value === null) delete next[subjectId];
        else next[subjectId] = value;
        setDistributionRaw(Object.keys(next).length > 0 ? JSON.stringify(next) : "");
    };

    // Nota de corte e chance de passar. Usa o % ponderado pela distribuição acima.
    const cutoff = toCount(cutoffRaw, examSize);
    const chance = cutoff !== null ? chanceToReach(cutoff, examSize, weightedPercent / 100) : null;
    const expectedHits = Math.round((weightedPercent / 100) * examSize);
    // Acertos que você supera com 90% de chance (cenário mais cauteloso, útil para comparar com o corte).
    let safeHits = 0;
    for (let hits = examSize; hits >= 0; hits--) {
        if (chanceToReach(hits, examSize, weightedPercent / 100) >= 0.9) {
            safeHits = hits;
            break;
        }
    }

    // Meta de questões até a prova.
    const goal = toCount(goalRaw, 1_000_000);
    const ok = projection.status === "ok" ? projection : null;
    const done = stats.overall.total;
    const neededPerDay = ok && goal !== null && ok.daysLeft > 0 ? Math.max(0, Math.ceil((goal - done) / ok.daysLeft)) : null;

    const scenarios = ok
        ? Array.from(new Set([...PACE_SCENARIOS, Math.round(ok.perDay)]))
              .filter((rate) => rate > 0)
              .sort((a, b) => a - b)
        : [];

    return (
        <>
            {/* Nota de corte */}
            <Card className="lg:col-span-1">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-muted-foreground" /> Chance de passar
                    </CardTitle>
                    <CardDescription>Informe quantos acertos a nota de corte exige.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-foreground/4 p-3">
                        <div>
                            <dt className="text-xs text-muted-foreground">Acertos esperados</dt>
                            <dd className="font-heading text-xl font-semibold tabular-nums">{expectedHits}<span className="ml-1 text-xs font-normal text-muted-foreground">de {examSize}</span></dd>
                        </div>
                        <div>
                            <dt className="text-xs text-muted-foreground" title="Número de acertos que você supera em 9 de cada 10 provas, pelas suas estatísticas">Quase certo (90%)</dt>
                            <dd className="font-heading text-xl font-semibold tabular-nums">{safeHits}<span className="ml-1 text-xs font-normal text-muted-foreground">ou mais</span></dd>
                        </div>
                    </dl>
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                        Nota de corte
                        <Input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={examSize}
                            value={cutoffRaw}
                            placeholder="0"
                            onChange={(event) => setCutoffRaw(event.target.value)}
                            className="h-8 w-20"
                            aria-label="Acertos necessários para passar"
                        />
                        de {examSize}
                    </label>

                    {chance !== null && cutoff !== null ? (
                        <div className="space-y-1">
                            <p className={cn("font-heading text-3xl font-semibold tabular-nums", getLevel(chance * 100, target).text)}>
                                {chance >= 0.995 ? "> 99%" : chance < 0.005 ? "< 1%" : formatPercent(Math.round(chance * 1000) / 10)}
                            </p>
                            <p className="text-sm text-muted-foreground">
                                Você deve acertar cerca de {expectedHits}, {expectedHits >= cutoff ? `${expectedHits - cutoff} acima` : `${cutoff - expectedHits} abaixo`} do corte.
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Considera o seu acerto ponderado ({formatPercent(Math.round(weightedPercent * 10) / 10)}) e a variação normal de uma prova.
                            </p>
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">Digite a nota de corte para ver a chance de ficar acima dela.</p>
                    )}

                    <HitsDistribution examSize={examSize} p={weightedPercent / 100} cutoff={cutoff} />
                </CardContent>
            </Card>

            {/* Distribuição por matéria */}
            <Card className="lg:col-span-2">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <ListOrdered className="h-4 w-4 text-muted-foreground" /> Prova por matéria
                    </CardTitle>
                    <CardDescription>
                        Informe quantas questões cada matéria tem na prova (veja o edital). Sem isso, a prova é dividida igualmente.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    {rows.length === 0 ? (
                        <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma matéria ativa.</p>
                    ) : (
                        <>
                            <div className="space-y-1.5">
                                <CompositionBar items={rows.map((row) => ({ id: row.subject.id, title: row.subject.title, color: row.subject.color, questions: row.questions }))} />
                                <p className="text-[11px] text-muted-foreground">Peso de cada matéria na prova. As cores seguem as das suas matérias.</p>
                            </div>

                            <div className="max-h-[32rem] overflow-auto">
                                <table className="w-full text-sm">
                                    <thead className="text-xs text-muted-foreground">
                                        <tr className="border-b border-border">
                                            <th className="py-2 text-left font-normal">Matéria</th>
                                            <th className="px-2 py-2 text-right font-normal">Seu acerto</th>
                                            <th className="px-2 py-2 text-right font-normal">Questões na prova</th>
                                            <th className="py-2 pl-2 text-left font-normal">Acertos esperados</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {rows.map((row) => (
                                            <tr key={row.subject.id}>
                                                <td className="py-2 pr-2">
                                                    <span className="flex items-center gap-2">
                                                        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.subject.color }} />
                                                        <span>{row.subject.title}</span>
                                                    </span>
                                                </td>
                                                <td className={cn("px-2 py-2 text-right tabular-nums", getLevel(row.percent, target).text)}>
                                                    {formatPercent(Math.round(row.percent * 10) / 10)}
                                                    {!row.hasData && <span className="ml-1 text-xs text-muted-foreground" title="Sem questões nesta matéria: usa o acerto geral">*</span>}
                                                </td>
                                                <td className="px-2 py-2 text-right">
                                                    <Input
                                                        type="number"
                                                        inputMode="numeric"
                                                        min={0}
                                                        max={examSize}
                                                        value={row.questions}
                                                        onChange={(event) => setQuestions(row.subject.id, event.target.value)}
                                                        className="ml-auto h-8 w-20 text-right"
                                                        aria-label={`Questões de ${row.subject.title} na prova`}
                                                    />
                                                </td>
                                                <td className="min-w-40 py-2 pl-2">
                                                    <div className="flex items-center gap-2">
                                                        <div className="min-w-0 flex-1">
                                                            <HitsBar questions={row.questions} expected={row.expected} color={row.subject.color} scaleMax={maxQuestions} />
                                                        </div>
                                                        <span className="w-9 shrink-0 text-right font-semibold tabular-nums">{row.expected.toFixed(1).replace(".", ",")}</span>
                                                    </div>
                                                    {row.subject.id === mostToGain?.subject.id && (
                                                        <span className="mt-1 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                                                            onde mais se perde ({row.questions - row.expected > 0 ? (row.questions - row.expected).toFixed(1).replace(".", ",") : 0} erros)
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot>
                                        <tr className="border-t border-border font-semibold">
                                            <td className="py-2">Total</td>
                                            <td className="px-2 py-2 text-right tabular-nums">{formatPercent(Math.round(weightedPercent * 10) / 10)}</td>
                                            <td className={cn("px-2 py-2 text-right tabular-nums", distributed !== examSize && "text-amber-600 dark:text-amber-400")}>
                                                {distributed}
                                            </td>
                                            <td className="py-2 pl-2 tabular-nums">{expectedHits}</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                <span>
                                    {distributed !== examSize
                                        ? `A soma é ${distributed}, mas a prova tem ${examSize} questões. Ajuste para bater.`
                                        : "A soma bate com o total da prova."}
                                    {rows.some((row) => !row.hasData) && " * Sem questões feitas: usa o acerto geral."}
                                </span>
                                {isCustom && (
                                    <Button type="button" variant="outline" size="sm" onClick={() => setDistributionRaw("")}>
                                        Dividir igualmente
                                    </Button>
                                )}
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>

            {/* Cenários de ritmo */}
            <Card className="lg:col-span-3">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Gauge className="h-4 w-4 text-muted-foreground" /> Cenários de ritmo
                    </CardTitle>
                    <CardDescription>Quantas questões você terá feito até a prova em cada ritmo diário.</CardDescription>
                </CardHeader>
                <CardContent>
                    {!ok ? (
                        <p className="text-sm text-muted-foreground">Defina a data da prova no Dashboard para ver os cenários.</p>
                    ) : (
                        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:divide-x md:divide-border">
                            <PaceBars
                                done={done}
                                goal={goal}
                                rows={scenarios.map((rate) => {
                                    const isCurrent = rate === Math.round(ok.perDay);
                                    return { rate, current: isCurrent, total: isCurrent ? ok.projectedTotal : done + rate * ok.daysLeft };
                                })}
                            />

                            <div className="space-y-3 md:pl-6">
                                <label className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                    Quero chegar a
                                    <Input
                                        type="number"
                                        inputMode="numeric"
                                        min={0}
                                        value={goalRaw}
                                        placeholder={String(Math.ceil((done + ok.perDay * ok.daysLeft) / 1000) * 1000)}
                                        onChange={(event) => setGoalRaw(event.target.value)}
                                        className="h-8 w-28"
                                        aria-label="Meta de questões até a prova"
                                    />
                                    questões até a prova
                                </label>

                                {goal !== null && neededPerDay !== null ? (
                                    <div className="space-y-1">
                                        <p className="font-heading text-3xl font-semibold tabular-nums">
                                            {neededPerDay}<span className="ml-1 text-sm font-normal text-muted-foreground">por dia</span>
                                        </p>
                                        <p className="text-sm text-muted-foreground">
                                            {goal <= done
                                                ? "Você já passou dessa meta."
                                                : neededPerDay <= Math.round(ok.perDay)
                                                    ? `Seu ritmo atual (${Math.round(ok.perDay)} por dia) já é suficiente.`
                                                    : `São ${neededPerDay - Math.round(ok.perDay)} por dia a mais que o seu ritmo atual (${Math.round(ok.perDay)}).`}
                                        </p>
                                    </div>
                                ) : (
                                    <p className="text-sm text-muted-foreground">Digite uma meta para ver o ritmo diário necessário.</p>
                                )}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        </>
    );
}
