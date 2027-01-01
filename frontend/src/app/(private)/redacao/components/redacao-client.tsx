"use client";

import { createEssayAction, deleteEssayAction, updateEssayAction, updateEssayCriteriaAction } from "@/actions/essays.actions";
import { getLevel } from "@/app/(private)/desempenho/components/performance-utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { describeFailure, toastError, toastUndo } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import { Essay, EssayCriterionDefinition, EssayInput, EssaysState } from "@/types/essay";
import { EssaySkeleton } from "@/types/essaySkeleton";
import { Repertoire } from "@/types/repertoire";
import { BookMarked, ChevronRight, Clock, TrendingUp, TriangleAlert, Workflow, FileText, ListChecks, PenLine, Pencil, Plus, Rows3, Settings2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { CriteriaDialog } from "./criteria-dialog";
import { EssayDialog, draftKey } from "./essay-dialog";
import { EssayEditor, textToHtml } from "./essay-editor";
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

/** Linha compacta da lista: tema, data e nota. Os detalhes abrem ao clicar. */
function EssayRow({ essay, onOpen }: { essay: Essay; onOpen: () => void }) {
    const level = getLevel(essay.percent);
    // Critério com a menor nota (em % do máximo): onde focar na próxima redação.
    const weakest = essay.criteria.reduce<Essay["criteria"][number] | null>((low, c) => {
        const pct = c.max > 0 ? c.score / c.max : 1;
        const lowPct = low && low.max > 0 ? low.score / low.max : 2;
        return pct < lowPct ? c : low;
    }, null);

    return (
        <li>
            <button
                type="button"
                onClick={onOpen}
                aria-label={`Ver redação: ${essay.theme}`}
                className="flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-border bg-foreground/4 px-4 py-3 text-left transition-colors hover:bg-foreground/8 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            >
                <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium leading-snug text-balance">{essay.theme}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                        <span>{formatDay(essay.writtenAt)}</span>
                        {essay.durationMinutes !== null && <span className="flex items-center gap-1"><Clock className="size-3" aria-hidden /> {formatDuration(essay.durationMinutes)}</span>}
                        {essay.lines !== null && <span className="flex items-center gap-1"><Rows3 className="size-3" aria-hidden /> {essay.lines} {essay.lines === 1 ? "linha" : "linhas"}</span>}
                    </p>
                    {weakest && (
                        <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="shrink-0">Menor nota:</span>
                            <span className="truncate text-foreground/80">{weakest.name}</span>
                            <span className="shrink-0 tabular-nums">({formatScore(weakest.score)}/{formatScore(weakest.max)})</span>
                        </p>
                    )}
                </div>

                <div className="w-28 shrink-0 text-right">
                    <p className="text-lg font-semibold leading-none tabular-nums">
                        <span className={level.text}>{formatScore(essay.totalScore)}</span>
                        <span className="text-xs font-normal text-muted-foreground"> / {formatScore(essay.maxScore)}</span>
                    </p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-foreground/10" aria-hidden>
                        <div className={cn("h-full rounded-full", level.bar)} style={{ width: `${Math.min(100, essay.percent)}%` }} />
                    </div>
                    <p className={cn("mt-1 text-xs font-medium tabular-nums", level.text)}>{formatPercent(essay.percent)}</p>
                </div>

                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
        </li>
    );
}

/** Tudo de uma redação em uma janela: nota, critérios, erros, observações e texto. */
function EssayDetail({ essay, onClose, onEdit, onDelete, disabled }: { essay: Essay | null; onClose: () => void; onEdit: (essay: Essay) => void; onDelete: (essay: Essay) => void; disabled: boolean }) {
    // Guarda a última redação para o conteúdo não sumir durante a animação de fechar.
    const [shown, setShown] = useState<Essay | null>(essay);
    if (essay && essay !== shown) setShown(essay);
    const current = essay ?? shown;
    const level = current ? getLevel(current.percent) : null;

    return (
        <Dialog open={essay !== null} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[90dvh] w-[95vw] flex-col gap-0 overflow-hidden p-0 sm:max-w-[54rem]">
                {current && level && (
                    <>
                        <DialogHeader className="shrink-0 gap-2 border-b px-5 py-4 pr-12">
                            <DialogTitle className="text-lg leading-snug text-balance">{current.theme}</DialogTitle>
                            <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                <span>{formatDay(current.writtenAt)}</span>
                                {current.durationMinutes !== null && <span className="flex items-center gap-1"><Clock className="size-3" aria-hidden /> {formatDuration(current.durationMinutes)}</span>}
                                {current.lines !== null && <span className="flex items-center gap-1"><Rows3 className="size-3" aria-hidden /> {current.lines} {current.lines === 1 ? "linha" : "linhas"}</span>}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-auto px-5 py-5">
                            <div className="flex items-baseline gap-3">
                                <p className="text-4xl font-semibold leading-none tabular-nums">
                                    <span className={level.text}>{formatScore(current.totalScore)}</span>
                                    <span className="text-lg font-normal text-muted-foreground"> / {formatScore(current.maxScore)}</span>
                                </p>
                                <p className={cn("text-sm font-medium tabular-nums", level.text)}>{formatPercent(current.percent)}</p>
                            </div>

                            <section>
                                <h4 className="mb-2 text-sm font-medium">Critérios</h4>
                                <ul className="flex flex-col gap-3">
                                    {current.criteria.map((criterion) => {
                                        const percent = criterion.max > 0 ? Math.round((criterion.score / criterion.max) * 10000) / 100 : 0;
                                        return (
                                            <li key={criterion.name} className="flex flex-col gap-1">
                                                <div className="flex items-baseline justify-between gap-3 text-sm">
                                                    <span className="min-w-0 text-balance">{criterion.name}</span>
                                                    <span className="shrink-0 tabular-nums">
                                                        <span className="font-medium">{formatScore(criterion.score)}</span>
                                                        <span className="text-muted-foreground"> / {formatScore(criterion.max)}</span>
                                                    </span>
                                                </div>
                                                <div className="h-2 overflow-hidden rounded-full bg-foreground/10" role="img" aria-label={`${criterion.name}: ${formatPercent(round1(percent))}`}>
                                                    <div className={cn("h-full rounded-full", getLevel(percent).bar)} style={{ width: `${percent}%` }} />
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>

                            {current.errors.length > 0 && (
                                <section>
                                    <h4 className="mb-2 text-sm font-medium">Erros observados</h4>
                                    <ul className="flex flex-wrap gap-1.5">
                                        {current.errors.map((error) => (
                                            <li key={error} className="rounded-full bg-red-500/12 px-2.5 py-0.5 text-xs text-red-700 dark:text-red-300">{error}</li>
                                        ))}
                                    </ul>
                                </section>
                            )}

                            {current.notes.trim() !== "" && (
                                <section>
                                    <h4 className="mb-2 text-sm font-medium">Observações</h4>
                                    <p className="whitespace-pre-wrap rounded-xl bg-foreground/5 p-3 text-sm">{current.notes}</p>
                                </section>
                            )}

                            {current.text.trim() !== "" && (
                                <section className="shrink-0 overflow-x-auto">
                                    <h4 className="mb-2 text-sm font-medium">Texto</h4>
                                    <EssayEditor key={current.id + current.textHtml + current.text} title={current.theme} html={current.textHtml || textToHtml(current.text)} />
                                </section>
                            )}
                        </div>

                        <footer className="flex shrink-0 items-center justify-between gap-2 border-t px-5 py-3">
                            <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onDelete(current)} className="text-destructive hover:text-destructive">
                                <Trash2 className="size-4" /> Excluir
                            </Button>
                            <Button type="button" size="sm" disabled={disabled} onClick={() => onEdit(current)}>
                                <Pencil className="size-4" /> Editar
                            </Button>
                        </footer>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

export function RedacaoClient({ state, repertoires, skeletons }: { state: EssaysState; repertoires: Repertoire[]; skeletons: EssaySkeleton[] }) {
    const router = useRouter();
    const { criteria, isDefaultCriteria } = state;
    const essays = useMemo(() => state.essays.filter((essay) => !essay.draft), [state.essays]);
    const drafts = state.essays.filter((essay) => essay.draft);

    const [editing, setEditing] = useState<Essay | null>(null);
    const [viewing, setViewing] = useState<Essay | null>(null);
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
        textHtml: essay.textHtml,
        draft: essay.draft,
        scratch: essay.scratch,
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
                localStorage.removeItem(draftKey(editing));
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
            <div role="tablist" aria-label="Seções da redação" className="flex gap-1 self-start overflow-x-auto rounded-xl border border-border bg-foreground/4 p-1 text-sm max-w-full max-sm:grid max-sm:grid-cols-6 max-sm:self-stretch">
                {([["redacoes", "Redações", FileText], ["evolucao", "Evolução", TrendingUp], ["erros", "Erros", TriangleAlert], ["repertorio", "Repertório", BookMarked], ["esqueleto", "Esqueleto", Workflow]] as const).map(([key, label, TabIcon]) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={tab === key}
                        onClick={() => setTab(key)}
                        className={cn(
                            "flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-4 py-1.5 max-sm:col-span-2 max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-[0.8rem] max-sm:[&:nth-child(n+4)]:col-span-3 transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none motion-reduce:transition-none",
                            tab === key ? "bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <TabIcon className="size-4" aria-hidden />
                        {label}
                    </button>
                ))}
            </div>

            {isEssayTab && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground max-sm:flex-wrap">
                        <ListChecks className="size-4" aria-hidden />
                        {criteria.length} {criteria.length === 1 ? "critério" : "critérios"} · nota máxima {formatScore(maxTotal)}
                        {isDefaultCriteria && <span className="text-xs">(modelo padrão, ajuste ao da sua banca)</span>}
                    </p>
                    <div className="flex items-center gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
                        <Button variant="outline" size="sm" onClick={() => setCriteriaOpen(true)} disabled={isBusy}>
                            <Settings2 className="size-4" /> Critérios
                        </Button>
                        <Button size="sm" onClick={openNew} disabled={isBusy}>
                            <Plus className="size-4" /> Nova redação
                        </Button>
                    </div>
                </div>
            )}

            {tab !== "repertorio" && tab !== "esqueleto" && drafts.length > 0 && (
                <section className="flex flex-col gap-2 rounded-2xl border border-dashed p-3">
                    <h2 className="text-sm font-medium">Rascunhos</h2>
                    <ul className="flex flex-col gap-1">
                        {drafts.map((draft) => (
                            <li key={draft.id} className="flex items-center gap-2 max-sm:flex-wrap max-sm:justify-end">
                                <span className="min-w-0 flex-1 truncate text-sm max-sm:basis-full">{draft.theme}</span>
                                <Button size="sm" variant="outline" disabled={isBusy} onClick={() => openEdit(draft)}>Continuar escrevendo</Button>
                                <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => void handleDelete(draft)}>Excluir</Button>
                            </li>
                        ))}
                    </ul>
                </section>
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

                    <ul className="flex flex-col gap-2">
                        {essays.map((essay) => (
                            <EssayRow key={essay.id} essay={essay} onOpen={() => setViewing(essay)} />
                        ))}
                    </ul>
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

            <EssayDetail
                essay={viewing}
                disabled={isBusy}
                onClose={() => setViewing(null)}
                onEdit={(essay) => {
                    setViewing(null);
                    openEdit(essay);
                }}
                onDelete={(essay) => {
                    setViewing(null);
                    void handleDelete(essay);
                }}
            />
            <EssayDialog open={essayDialogOpen} onOpenChange={setEssayDialogOpen} essay={editing} criteria={criteria} repertoires={repertoires} skeletons={skeletons} isBusy={isBusy} onSubmit={(input) => void handleSubmit(input)} />
            <CriteriaDialog open={criteriaOpen} onOpenChange={setCriteriaOpen} criteria={criteria} isBusy={isBusy} onSave={(next) => void handleSaveCriteria(next)} />
        </div>
    );
}
