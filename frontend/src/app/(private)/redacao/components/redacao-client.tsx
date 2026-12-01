"use client";

import { createEssayAction, deleteEssayAction, updateEssayAction, updateEssayCriteriaAction } from "@/actions/essays.actions";
import { getLevel } from "@/app/(private)/desempenho/components/performance-utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { describeFailure, toastError, toastUndo } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import { Essay, EssayCriterionDefinition, EssayInput, EssaysState } from "@/types/essay";
import { EssaySkeleton } from "@/types/essaySkeleton";
import { Repertoire } from "@/types/repertoire";
import { ChevronDown, Clock, FileText, ListChecks, PenLine, Pencil, Plus, Rows3, Settings2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { CriteriaDialog } from "./criteria-dialog";
import { EssayDialog } from "./essay-dialog";
import { EssayErrors } from "./essay-errors";
import { EssayEvolution } from "./essay-evolution";
import { EssayRepertorio } from "./essay-repertorio";
import { EssayEsqueleto } from "./essay-esqueleto";
import { formatDay, formatDuration, formatScore } from "./essay-utils";

const round1 = (value: number) => Math.round(value * 10) / 10;
const formatPercent = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1).replace(".", ",")}%`;

function Stat({ label, value, hint, valueClass }: { label: string; value: string; hint?: string; valueClass?: string }) {
    return (
        <div className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-foreground/5 px-3.5 py-3">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className={cn("truncate text-xl font-semibold leading-tight tabular-nums", valueClass)}>{value}</span>
            {hint && <span className="truncate text-xs text-muted-foreground">{hint}</span>}
        </div>
    );
}

function EssayCard({ essay, onEdit, onDelete, disabled }: { essay: Essay; onEdit: () => void; onDelete: () => void; disabled: boolean }) {
    const [open, setOpen] = useState(false);
    const level = getLevel(essay.percent);
    const hasDetails = essay.text.trim() !== "" || essay.notes.trim() !== "";

    return (
        <Card size="sm">
            <CardContent className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-1">
                        <h3 className="text-base font-semibold leading-snug text-balance">{essay.theme}</h3>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span>{formatDay(essay.writtenAt)}</span>
                            {essay.durationMinutes !== null && (
                                <span className="flex items-center gap-1"><Clock className="size-3" aria-hidden /> {formatDuration(essay.durationMinutes)}</span>
                            )}
                            {essay.lines !== null && (
                                <span className="flex items-center gap-1"><Rows3 className="size-3" aria-hidden /> {essay.lines} {essay.lines === 1 ? "linha" : "linhas"}</span>
                            )}
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="text-right">
                            <p className="text-2xl font-semibold leading-none tabular-nums">
                                <span className={level.text}>{formatScore(essay.totalScore)}</span>
                                <span className="text-sm font-normal text-muted-foreground"> / {formatScore(essay.maxScore)}</span>
                            </p>
                            <p className={cn("mt-1 text-xs font-medium tabular-nums", level.text)}>{formatPercent(essay.percent)}</p>
                        </div>
                        <div className="flex items-center">
                            <Button type="button" variant="ghost" size="icon-sm" onClick={onEdit} disabled={disabled} aria-label={`Editar redação: ${essay.theme}`} title="Editar">
                                <Pencil className="size-4" />
                            </Button>
                            <Button type="button" variant="ghost" size="icon-sm" onClick={onDelete} disabled={disabled} aria-label={`Excluir redação: ${essay.theme}`} title="Excluir" className="hover:text-destructive">
                                <Trash2 className="size-4" />
                            </Button>
                        </div>
                    </div>
                </div>

                <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                    {essay.criteria.map((criterion) => {
                        const percent = criterion.max > 0 ? Math.round((criterion.score / criterion.max) * 10000) / 100 : 0;
                        const criterionLevel = getLevel(percent);
                        return (
                            <li key={criterion.name} className="flex flex-col gap-1">
                                <div className="flex items-baseline justify-between gap-2 text-xs">
                                    <span className="min-w-0 truncate text-muted-foreground">{criterion.name}</span>
                                    <span className="shrink-0 tabular-nums">
                                        <span className="font-medium">{formatScore(criterion.score)}</span>
                                        <span className="text-muted-foreground"> / {formatScore(criterion.max)}</span>
                                    </span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10" role="img" aria-label={`${criterion.name}: ${formatPercent(round1(percent))}`}>
                                    <div className={cn("h-full rounded-full", criterionLevel.bar)} style={{ width: `${percent}%` }} />
                                </div>
                            </li>
                        );
                    })}
                </ul>

                {essay.errors.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5" aria-label="Erros observados">
                        {essay.errors.map((error) => (
                            <li key={error} className="rounded-full bg-red-500/12 px-2 py-0.5 text-xs text-red-700 dark:text-red-300">{error}</li>
                        ))}
                    </ul>
                )}

                {hasDetails && (
                    <div>
                        <button
                            type="button"
                            onClick={() => setOpen((value) => !value)}
                            aria-expanded={open}
                            className="flex items-center gap-1 rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
                            {open ? "Ocultar texto e observações" : "Ver texto e observações"}
                        </button>
                        {open && (
                            <div className="mt-3 flex flex-col gap-3">
                                {essay.notes.trim() !== "" && (
                                    <div className="rounded-xl bg-foreground/5 p-3">
                                        <p className="mb-1 text-xs font-medium text-muted-foreground">Observações</p>
                                        <p className="whitespace-pre-wrap text-sm">{essay.notes}</p>
                                    </div>
                                )}
                                {essay.text.trim() !== "" && (
                                    <div className="rounded-xl bg-foreground/5 p-3">
                                        <p className="mb-1 text-xs font-medium text-muted-foreground">Texto</p>
                                        <p className="max-h-96 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed">{essay.text}</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export function RedacaoClient({ state, repertoires, skeletons }: { state: EssaysState; repertoires: Repertoire[]; skeletons: EssaySkeleton[] }) {
    const router = useRouter();
    const { essays, criteria, isDefaultCriteria } = state;

    const [editing, setEditing] = useState<Essay | null>(null);
    const [essayDialogOpen, setEssayDialogOpen] = useState(false);
    const [criteriaOpen, setCriteriaOpen] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [tab, setTab] = useState<"redacoes" | "evolucao" | "erros" | "repertorio" | "esqueleto">("redacoes");

    const summary = useMemo(() => {
        if (essays.length === 0) return null;
        // essays vem do mais recente para o mais antigo.
        const average = essays.reduce((sum, essay) => sum + essay.percent, 0) / essays.length;
        const best = essays.reduce((top, essay) => (essay.percent > top.percent ? essay : top), essays[0]);
        const delta = essays.length >= 2 ? round1(essays[0].percent - essays[1].percent) : null;
        return { average: round1(average), best, last: essays[0], delta };
    }, [essays]);

    const openNew = () => {
        setEditing(null);
        setEssayDialogOpen(true);
    };
    const openEdit = (essay: Essay) => {
        setEditing(essay);
        setEssayDialogOpen(true);
    };

    const toInput = (essay: Essay): EssayInput => ({
        theme: essay.theme,
        writtenAt: essay.writtenAt,
        durationMinutes: essay.durationMinutes,
        lines: essay.lines,
        criteria: essay.criteria,
        errors: essay.errors,
        text: essay.text,
        notes: essay.notes,
    });

    const handleSubmit = async (input: EssayInput) => {
        if (isBusy) return;
        setIsBusy(true);
        const id = "essay-save";
        toast.loading("Salvando redação...", { id });
        try {
            const result = editing ? await updateEssayAction(editing.id, input) : await createEssayAction(input);
            if (result.success) {
                toast.success(result.message, { id });
                setEssayDialogOpen(false);
                router.refresh();
            } else {
                toastError(describeFailure("Não foi possível salvar a redação", result.message), { id });
            }
        } catch (error) {
            toastError(describeFailure("Erro ao salvar a redação", error), { id, retry: () => void handleSubmit(input) });
        } finally {
            setIsBusy(false);
        }
    };

    const handleDelete = async (essay: Essay) => {
        if (isBusy) return;
        setIsBusy(true);
        try {
            const result = await deleteEssayAction(essay.id);
            if (!result.success) {
                toastError(describeFailure("Não foi possível excluir a redação", result.message));
                return;
            }
            router.refresh();
            toastUndo("Redação excluída.", async () => {
                const restored = await createEssayAction(toInput(essay));
                if (restored.success) router.refresh();
                else toastError(describeFailure("Não foi possível desfazer", restored.message));
            });
        } catch (error) {
            toastError(describeFailure("Erro ao excluir a redação", error));
        } finally {
            setIsBusy(false);
        }
    };

    const handleSaveCriteria = async (next: EssayCriterionDefinition[]) => {
        if (isBusy) return;
        setIsBusy(true);
        try {
            const result = await updateEssayCriteriaAction(next);
            if (result.success) {
                toast.success(result.message);
                setCriteriaOpen(false);
                router.refresh();
            } else {
                toastError(describeFailure("Não foi possível salvar os critérios", result.message));
            }
        } catch (error) {
            toastError(describeFailure("Erro ao salvar os critérios", error), { retry: () => void handleSaveCriteria(next) });
        } finally {
            setIsBusy(false);
        }
    };

    const isEssayTab = tab === "redacoes" || tab === "evolucao" || tab === "erros";
    const maxTotal = criteria.reduce((sum, c) => sum + c.max, 0);

    return (
        <div className="flex flex-col gap-4">
            <div role="tablist" aria-label="Seções da redação" className="flex gap-1 self-start overflow-x-auto rounded-xl border border-border bg-foreground/4 p-1 text-sm max-w-full">
                {([["redacoes", "Redações"], ["evolucao", "Evolução"], ["erros", "Erros"], ["repertorio", "Repertório"], ["esqueleto", "Esqueleto"]] as const).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={tab === key}
                        onClick={() => setTab(key)}
                        className={cn(
                            "shrink-0 cursor-pointer rounded-lg px-4 py-1.5 transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none motion-reduce:transition-none",
                            tab === key ? "bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {isEssayTab && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <ListChecks className="size-4" aria-hidden />
                        {criteria.length} {criteria.length === 1 ? "critério" : "critérios"} · nota máxima {formatScore(maxTotal)}
                        {isDefaultCriteria && <span className="text-xs">(modelo padrão, ajuste ao da sua banca)</span>}
                    </p>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setCriteriaOpen(true)} disabled={isBusy}>
                            <Settings2 className="size-4" /> Critérios
                        </Button>
                        <Button size="sm" onClick={openNew} disabled={isBusy}>
                            <Plus className="size-4" /> Nova redação
                        </Button>
                    </div>
                </div>
            )}

            {tab === "repertorio" && <EssayRepertorio repertoires={repertoires} />}
            {tab === "esqueleto" && <EssayEsqueleto skeletons={skeletons} />}

            {isEssayTab && (summary ? (
                <>
                    {tab === "evolucao" && <EssayEvolution essays={essays} />}
                    {tab === "erros" && <EssayErrors essays={essays} />}
                    {tab === "redacoes" && (
                    <>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <Stat label="Redações" value={String(essays.length)} hint={`última em ${formatDay(summary.last.writtenAt)}`} />
                        <Stat label="Média" value={formatPercent(summary.average)} valueClass={getLevel(summary.average).text} hint="da nota máxima" />
                        <Stat label="Melhor nota" value={formatPercent(summary.best.percent)} valueClass={getLevel(summary.best.percent).text} hint={formatDay(summary.best.writtenAt)} />
                        <Stat
                            label="Última nota"
                            value={formatPercent(summary.last.percent)}
                            valueClass={getLevel(summary.last.percent).text}
                            hint={summary.delta === null ? "primeira redação" : summary.delta === 0 ? "igual à anterior" : `${summary.delta > 0 ? "+" : ""}${formatPercent(summary.delta)} vs. a anterior`}
                        />
                    </div>

                    <div className="flex flex-col gap-3">
                        {essays.map((essay) => (
                            <EssayCard key={essay.id} essay={essay} disabled={isBusy} onEdit={() => openEdit(essay)} onDelete={() => void handleDelete(essay)} />
                        ))}
                    </div>
                    </>
                    )}
                </>
            ) : (
                <Card>
                    <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><PenLine className="size-6" aria-hidden /></span>
                        <div>
                            <p className="font-medium">Nenhuma redação registrada ainda</p>
                            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                                Registre o tema e a nota de cada critério para acompanhar sua nota ao longo do tempo. Confira antes se os critérios são os da sua banca.
                            </p>
                        </div>
                        <div className="flex flex-wrap justify-center gap-2">
                            <Button onClick={openNew}><FileText className="size-4" /> Registrar primeira redação</Button>
                            <Button variant="outline" onClick={() => setCriteriaOpen(true)}><Settings2 className="size-4" /> Ajustar critérios</Button>
                        </div>
                    </CardContent>
                </Card>
            ))}

            <EssayDialog open={essayDialogOpen} onOpenChange={setEssayDialogOpen} essay={editing} criteria={criteria} isBusy={isBusy} onSubmit={(input) => void handleSubmit(input)} />
            <CriteriaDialog open={criteriaOpen} onOpenChange={setCriteriaOpen} criteria={criteria} isBusy={isBusy} onSave={(next) => void handleSaveCriteria(next)} />
        </div>
    );
}
