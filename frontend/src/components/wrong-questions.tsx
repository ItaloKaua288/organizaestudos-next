"use client";

import { createWrongQuestionAction, getWrongQuestionCountsAction, getWrongQuestionsAction } from "@/actions/wrongQuestions.actions";
import { WrongQuestionDialog } from "@/components/wrong-question-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { describeFailure, toastError } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import type { WrongQuestion, WrongQuestionInput } from "@/types/wrongQuestion";
import { ArrowRight, Check, ChevronDown, Eye, NotebookPen, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

// ---------------------------------------------------------------------------
// Contagem de pendentes por assunto (uma busca só para todas as linhas da página).
// ---------------------------------------------------------------------------
const COUNTS_TTL_MS = 30_000;
let countsCache: Promise<Record<string, number>> | null = null;

const invalidateCounts = () => {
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

type Summary = { phase: "loading" } | { phase: "error" } | { phase: "ready"; total: number; pending: number };

export function WrongQuestionsSection({ topicId, topicTitle, onPendingChange }: SectionProps) {
    const [summary, setSummary] = useState<Summary>({ phase: "loading" });
    const [dialogOpen, setDialogOpen] = useState(false);
    const [isBusy, setIsBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        void getWrongQuestionsAction(topicId).then((result) => {
            if (cancelled) return;
            setSummary(
                result.success
                    ? { phase: "ready", total: result.questions.length, pending: result.questions.filter((item) => !item.resolved).length }
                    : { phase: "error" }
            );
        });
        return () => {
            cancelled = true;
        };
    }, [topicId]);

    useEffect(() => {
        if (summary.phase === "ready") onPendingChange?.(summary.pending);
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
            setSummary((current) => (current.phase === "ready" ? { phase: "ready", total: current.total + 1, pending: current.pending + 1 } : current));
        } catch (error) {
            toastError(describeFailure("Erro ao salvar a questão", error));
        } finally {
            setIsBusy(false);
        }
    };

    const total = summary.phase === "ready" ? summary.total : 0;
    const pending = summary.phase === "ready" ? summary.pending : 0;

    return (
        <section aria-busy={summary.phase === "loading"}>
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">
                    Questões erradas
                    {pending > 0 && <span className="ml-2 text-xs font-normal text-muted-foreground">{pending} para rever</span>}
                </h3>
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
                <Link
                    href={`/desempenho?tab=erradas&topic=${topicId}`}
                    className={cn(buttonVariants({ variant: "outline" }), "h-auto w-full justify-between gap-3 px-3 py-2.5 whitespace-normal")}
                >
                    <span className="text-sm">
                        Ver {total === 1 ? "a questão errada" : `as ${total} questões erradas`} deste assunto
                        {pending > 0 && pending < total && <span className="block text-xs font-normal text-muted-foreground">{pending} pendentes, {total - pending} resolvidas</span>}
                    </span>
                    <ArrowRight className="size-4 shrink-0" aria-hidden />
                </Link>
            )}

            <WrongQuestionDialog open={dialogOpen} onOpenChange={setDialogOpen} question={null} topicTitle={topicTitle} isBusy={isBusy} onSubmit={(input) => void save(input)} />
        </section>
    );
}

type ItemProps = {
    item: WrongQuestion;
    /** Linha pequena acima da questão (ex.: o assunto, quando a lista mistura assuntos). */
    caption?: string;
    disabled: boolean;
    onReview: (correct: boolean) => void;
    onReopen?: () => void;
    onEdit: () => void;
    onDelete: () => void;
};

export function WrongQuestionItem({ item, caption, disabled, onReview, onReopen, onEdit, onDelete }: ItemProps) {
    const [open, setOpen] = useState(false);
    const [showAnswer, setShowAnswer] = useState(false);

    return (
        <li className={cn("rounded-xl border", item.resolved && "opacity-70")}>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                className="flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
                <span className="min-w-0 flex-1">
                    {caption && <span className="mb-0.5 block truncate text-xs font-medium text-muted-foreground">{caption}</span>}
                    <span className={cn("text-sm whitespace-pre-wrap", !open && "line-clamp-2")}>{item.statement}</span>
                    {(item.source || item.resolved || item.reviewCount > 0) && (
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                            {item.source && <span>{item.source}</span>}
                            {item.reviewCount > 0 && <span>revista {item.reviewCount} {item.reviewCount === 1 ? "vez" : "vezes"}</span>}
                            {item.resolved && <span className="font-medium text-emerald-600 dark:text-emerald-400">resolvida</span>}
                        </span>
                    )}
                </span>
                <ChevronDown className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
            </button>

            {open && (
                <div className="flex flex-col gap-3 border-t px-3 py-3">
                    {item.answer && (
                        showAnswer ? (
                            <p className="rounded-lg bg-foreground/5 px-3 py-2 text-sm whitespace-pre-wrap">{item.answer}</p>
                        ) : (
                            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setShowAnswer(true)}>
                                <Eye aria-hidden />
                                Ver resposta
                            </Button>
                        )
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            {item.resolved ? (
                                <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onReopen}>
                                    <RotateCcw aria-hidden />
                                    Voltar para pendentes
                                </Button>
                            ) : (
                                <>
                                    <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={() => onReview(true)}>
                                        <Check aria-hidden />
                                        Acertei
                                    </Button>
                                    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onReview(false)}>
                                        Errei de novo
                                    </Button>
                                </>
                            )}
                        </div>
                        <div className="flex items-center">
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
        </li>
    );
}
