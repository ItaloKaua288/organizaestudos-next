"use client";

import { createWrongQuestionAction, getWrongQuestionCountsAction, getWrongQuestionsAction, reviewWrongQuestionAction } from "@/actions/wrongQuestions.actions";
import { WrongQuestionDialog } from "@/components/wrong-question-dialog";
import { WrongPracticeDialog } from "@/components/wrong-practice";
import { Button } from "@/components/ui/button";
import { describeFailure, toastError } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import { wrongReasonLabel, type WrongQuestion, type WrongQuestionInput } from "@/types/wrongQuestion";
import { ArrowRight, Check, ChevronDown, Eye, NotebookPen, Pencil, Play, Plus, RotateCcw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

// ---------------------------------------------------------------------------
// Contagem de pendentes por assunto (uma busca só para todas as linhas da página).
// ---------------------------------------------------------------------------
const COUNTS_TTL_MS = 30_000;
let countsCache: Promise<Record<string, number>> | null = null;

export const invalidateCounts = () => {
    countsCache = null;
};

function loadCounts() {
    if (!countsCache) {
        countsCache = getWrongQuestionCountsAction().catch(() => ({}));
        setTimeout(invalidateCounts, COUNTS_TTL_MS);
    }
    return countsCache;
}

/** Aviso discreto na linha da revisão: o assunto tem questões erradas esperando. */
export function WrongQuestionsBadge({ topicId }: { topicId: string }) {
    const [count, setCount] = useState(0);

    useEffect(() => {
        let cancelled = false;
        void loadCounts().then((counts) => {
            if (!cancelled) setCount(counts[topicId] ?? 0);
        });
        return () => {
            cancelled = true;
        };
    }, [topicId]);

    if (count === 0) return null;

    return (
        <span className="mt-0.5 flex items-center gap-1 text-start text-xs text-amber-700 dark:text-amber-300">
            <NotebookPen className="size-3 shrink-0" aria-hidden />
            {count} {count === 1 ? "questão errada para rever" : "questões erradas para rever"}
        </span>
    );
}

// ---------------------------------------------------------------------------
// Seção do painel do assunto: resumo curto, adicionar e link para ver as questões.
// ---------------------------------------------------------------------------
type SectionProps = {
    topicId: string;
    topicTitle: string;
    /** Avisa quantas questões estão pendentes (para destacar na revisão do assunto). */
    onPendingChange?: (pending: number) => void;
};

type Summary = { phase: "loading" } | { phase: "error" } | { phase: "ready"; items: WrongQuestion[] };

export function WrongQuestionsSection({ topicId, topicTitle, onPendingChange }: SectionProps) {
    const [summary, setSummary] = useState<Summary>({ phase: "loading" });
    const [dialogOpen, setDialogOpen] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [queue, setQueue] = useState<WrongQuestion[] | null>(null);

    useEffect(() => {
        let cancelled = false;
        void getWrongQuestionsAction(topicId).then((result) => {
            if (cancelled) return;
            setSummary(result.success ? { phase: "ready", items: result.questions } : { phase: "error" });
        });
        return () => {
            cancelled = true;
        };
    }, [topicId]);

    useEffect(() => {
        if (summary.phase === "ready") onPendingChange?.(summary.items.filter((item) => !item.resolved).length);
    }, [summary, onPendingChange]);

    const save = async (input: WrongQuestionInput) => {
        if (isBusy) return;
        setIsBusy(true);
        try {
            const result = await createWrongQuestionAction(topicId, input);
            if (!result.success) {
                toastError(describeFailure("Não foi possível salvar a questão", result.message));
                return;
            }
            toast.success(result.message);
            setDialogOpen(false);
            invalidateCounts();
            setSummary((current) => (current.phase === "ready" ? { phase: "ready", items: [result.question, ...current.items] } : current));
        } catch (error) {
            toastError(describeFailure("Erro ao salvar a questão", error));
        } finally {
            setIsBusy(false);
        }
    };

    const review = async (item: WrongQuestion, correct: boolean) => {
        try {
            const result = await reviewWrongQuestionAction(item.id, correct);
            if (!result.success) {
                toastError(describeFailure("Não foi possível registrar a revisão", result.message));
                return false;
            }
            invalidateCounts();
            setSummary((current) => (current.phase === "ready" ? { phase: "ready", items: current.items.map((entry) => (entry.id === item.id ? result.question : entry)) } : current));
            return true;
        } catch (error) {
            toastError(describeFailure("Erro ao registrar a revisão", error));
            return false;
        }
    };

    const total = summary.phase === "ready" ? summary.items.length : 0;
    const pendingItems = summary.phase === "ready" ? summary.items.filter((item) => !item.resolved) : [];
    const pending = pendingItems.length;

    return (
        <section aria-busy={summary.phase === "loading"}>
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Questões erradas</h3>
                <Button type="button" variant="ghost" size="sm" onClick={() => setDialogOpen(true)}>
                    <Plus aria-hidden />
                    Adicionar
                </Button>
            </div>

            {summary.phase === "loading" && <div className="h-10 animate-pulse rounded-xl bg-foreground/10" aria-label="Carregando questões erradas" />}
            {summary.phase === "error" && <p className="text-sm text-muted-foreground">Não foi possível carregar as questões erradas.</p>}

            {summary.phase === "ready" && total === 0 && (
                <p className="text-sm text-muted-foreground">
                    Anote aqui as questões que você errou neste assunto. Na próxima revisão dele, você refaz cada uma e marca se acertou.
                </p>
            )}

            {summary.phase === "ready" && total > 0 && (
                <div className="overflow-hidden rounded-xl border">
                    <div className="flex items-center gap-3 p-3">
                        <span
                            aria-hidden
                            className={cn(
                                "flex size-11 shrink-0 items-center justify-center rounded-xl text-lg font-semibold tabular-nums",
                                pending > 0 ? "bg-amber-500/12 text-amber-700 dark:text-amber-300" : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                            )}
                        >
                            {pending > 0 ? pending : <Check className="size-5" />}
                        </span>
                        <p className="min-w-0 flex-1 text-sm">
                            <span className="block font-medium">
                                {pending > 0 ? <><span className="sr-only">{pending} </span>Para rever</> : "Tudo resolvido"}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                                {total - pending} de {total} {total - pending === 1 ? "resolvida" : "resolvidas"}
                            </span>
                        </p>
                        {pending > 0 && (
                            <Button type="button" size="sm" onClick={() => setQueue(pendingItems)}>
                                <Play aria-hidden />
                                Refazer
                            </Button>
                        )}
                    </div>
                    <Link
                        href={`/desempenho?tab=erradas&topic=${topicId}`}
                        className="flex items-center justify-between gap-3 border-t px-3 py-2 text-sm text-muted-foreground transition-colors outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset"
                    >
                        {total === 1 ? "Ver a questão" : `Ver todas as ${total} questões`}
                        <ArrowRight className="size-4 shrink-0" aria-hidden />
                    </Link>
                </div>
            )}

            <WrongQuestionDialog open={dialogOpen} onOpenChange={setDialogOpen} question={null} topicTitle={topicTitle} isBusy={isBusy} onSubmit={(input) => void save(input)} />
            <WrongPracticeDialog queue={queue?.map((item) => ({ item, context: topicTitle })) ?? null} onClose={() => setQueue(null)} onReview={review} />
        </section>
    );
}

type ItemProps = {
    item: WrongQuestion;
    disabled: boolean;
    onReview: (correct: boolean) => void;
    onReopen?: () => void;
    onEdit: () => void;
    onDelete: () => void;
};

export function WrongQuestionItem({ item, disabled, onReview, onReopen, onEdit, onDelete }: ItemProps) {
    const [open, setOpen] = useState(false);
    const [showAnswer, setShowAnswer] = useState(false);
    const reviews = item.reviewCount === 0 ? "Ainda não revista" : `Revista ${item.reviewCount} ${item.reviewCount === 1 ? "vez" : "vezes"}`;

    return (
        // "border-0" tira a linha divisória da lista: cada questão já tem a própria caixa.
        <li className="border-0 px-2 py-1 first:pt-3 last:pb-3">
            <div className={cn("overflow-hidden rounded-xl border bg-foreground/[0.03] transition-colors", open ? "border-primary/40" : "hover:bg-foreground/[0.07]")}>
                <button
                    type="button"
                    onClick={() => setOpen((value) => !value)}
                    aria-expanded={open}
                    className="flex w-full cursor-pointer items-center gap-3 px-3 py-3 text-left outline-none focus-visible:bg-foreground/[0.07]"
                >
                    <span
                        aria-hidden
                        className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-lg",
                            item.resolved ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        )}
                    >
                        {item.resolved ? <Check className="size-4" /> : <RotateCcw className="size-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm font-medium wrap-anywhere", open ? "whitespace-pre-wrap" : "line-clamp-2")}>{item.statement}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            <span className={cn("font-medium", item.resolved ? "text-emerald-600 dark:text-emerald-400" : "text-amber-700 dark:text-amber-300")}>
                                {item.resolved ? "Resolvida" : "Para refazer"}
                            </span>
                            <span aria-hidden>·</span>
                            <span>{reviews}</span>
                            {item.source && (
                                <>
                                    <span aria-hidden>·</span>
                                    <span className="max-w-48 truncate">{item.source}</span>
                                </>
                            )}
                            {item.reason && <span className="rounded-full border px-2">{wrongReasonLabel(item.reason)}</span>}
                        </span>
                    </span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
                </button>

            {open && (
                <div className="border-t">
                    <div className="px-3 py-3 sm:pl-15">
                        {!item.answer ? (
                            <p className="text-sm text-muted-foreground">Sem resposta anotada. Use o lápis para adicionar.</p>
                        ) : showAnswer ? (
                            <div>
                                <p className="text-xs text-muted-foreground">Resposta</p>
                                <p className="mt-1 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">{item.answer}</p>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setShowAnswer(true)}
                                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground transition-colors outline-none hover:border-primary/50 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
                            >
                                <Eye className="size-4" aria-hidden />
                                Mostrar resposta
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-foreground/[0.03] px-3 py-2.5 sm:pl-15">
                        <div className="flex flex-wrap items-center gap-2">
                            {item.resolved ? (
                                <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onReopen}>
                                    <RotateCcw aria-hidden />
                                    Voltar para pendentes
                                </Button>
                            ) : (
                                <>
                                    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onReview(true)}>
                                        <Check aria-hidden />
                                        Acertei
                                    </Button>
                                    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onReview(false)}>
                                        <X aria-hidden />
                                        Errei de novo
                                    </Button>
                                </>
                            )}
                        </div>
                        <div className="ml-auto flex items-center gap-1">
                            <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} onClick={onEdit} aria-label="Editar questão" title="Editar">
                                <Pencil className="size-4" />
                            </Button>
                            <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} onClick={onDelete} aria-label="Excluir questão" title="Excluir" className="hover:text-destructive">
                                <Trash2 className="size-4" />
                            </Button>
                        </div>
                    </div>
                </div>
            )}
            </div>
        </li>
    );
}
