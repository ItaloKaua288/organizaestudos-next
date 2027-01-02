"use client";

import { createQuestionLogsAction } from "@/actions/questions.actions";
import { changeReviewStatus, type ReviewPerformance } from "@/actions/review.actions";
import { deleteAttachAction, openTopicAttachmentAction } from "@/actions/topics.actions";
import { getQuestionStatsAction } from "@/actions/questions.actions";
import { QuestionLogDialog } from "@/components/question-log-dialog";
import { WrongQuestionsSection } from "@/components/wrong-questions";
import { DifficultyHint } from "@/components/difficulty-hint";
import { PriorityMark, PriorityPicker } from "@/components/topic-priority";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { downloadTopicAttachment } from "@/lib/download-attachment";
import { formatRelativeTime } from "@/lib/relative-time";
import { lastStudiedAt } from "@/lib/last-studied";
import { getDueReview } from "@/lib/review-due";
import { useReviewLimit } from "@/components/review-limit-provider";
import { placeReviewDays, SKIPPED_SLOTS } from "@/lib/review-limit";
import { recurringIntervals } from "@/lib/review-interval";
import { describeFailure, toastError } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import type { QuestionEntryInput, QuestionTopicStat } from "@/types/question";
import type { Topic, TopicPriority, TopicStatus } from "@/types/topic";
import { BookText, Check, ClipboardCheck, Clock, Layers, Download, ExternalLink, FileText, Link2, GraduationCap, Paperclip, RotateCw, StickyNote, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AddFlashcardDialog } from "@/components/add-flashcard-dialog";
import { CreateNoteDialog } from "@/components/Create-note-dialog";
import { getColumn, KANBAN_COLUMNS } from "./kanban-config";
import { FlashcardsTab, MaterialEditor, NotesTab, TopicActions } from "./topic-sheet-tabs";
import { getOwnTitle, getReviewTimeline, type ReviewTone } from "./kanban-utils";

const NODE_STYLE: Record<ReviewTone, string> = {
    done: "bg-emerald-500 text-white",
    late: "bg-destructive/15 ring-2 ring-destructive",
    today: "bg-primary ring-4 ring-primary/25",
    upcoming: "ring-2 ring-foreground/25",
};

const TEXT_STYLE: Record<ReviewTone, string> = {
    done: "text-emerald-700 dark:text-emerald-400",
    late: "text-destructive",
    today: "font-medium text-primary",
    upcoming: "text-muted-foreground",
};

const TABS = [["study", "Estudo", GraduationCap], ["material", "Material", Paperclip], ["notes", "Anotações", StickyNote], ["cards", "Flashcards", Layers]] as const;
type TabKey = (typeof TABS)[number][0];

type KanbanTopicSheetProps = {
    /** Assunto aberto. Fica no último valor enquanto o painel fecha, para o conteúdo não sumir na animação. */
    topic: Topic | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onMove: (topic: Topic, to: TopicStatus) => void;
    /**
     * Além de ver, permite desfazer revisões e baixar/excluir anexos.
     */
    manage?: boolean;
    /** Quando o painel abre dentro da própria página da matéria: esconde o atalho "Abrir matéria". */
    onSubjectPage?: boolean;
};

export function KanbanTopicSheet({ topic, open, onOpenChange, onMove, manage = true, onSubjectPage = false }: KanbanTopicSheetProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            {/* Centralizado na tela; o cabeçalho e o rodapé ficam fixos e só o miolo rola. */}
            <DialogContent className="flex h-[92dvh] flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-2xl">
                {topic && <TopicDetail key={topic.id} topic={topic} onMove={onMove} manage={manage} onSubjectPage={onSubjectPage} onClose={() => onOpenChange(false)} />}
            </DialogContent>
        </Dialog>
    );
}

function TopicDetail({
    topic,
    onMove,
    manage,
    onSubjectPage,
    onClose,
}: {
    topic: Topic;
    onMove: (topic: Topic, to: TopicStatus) => void;
    manage: boolean;
    onSubjectPage: boolean;
    onClose: () => void;
}) {
    const router = useRouter();
    const [title, setTitle] = useState(() => getOwnTitle(topic));
    const [tab, setTab] = useState<TabKey>("study");
    const subject = topic.subject;
    const [questionsOpen, setQuestionsOpen] = useState(false);
    const [noteOpen, setNoteOpen] = useState(false);
    const [flashOpen, setFlashOpen] = useState(false);
    // Recarrega a aba aberta depois de criar algo pelos botões de baixo.
    const [contentVersion, setContentVersion] = useState(0);
    const [isBusy, setIsBusy] = useState(false);
    const [wrongPending, setWrongPending] = useState(0);
    // Prioridade em estado próprio: muda na hora quando é salva aqui (bandeira) ou pela sugestão de dificuldade.
    const [priority, setPriority] = useState<TopicPriority>(topic.priority ?? "NORMAL");
    // Muda ao registrar questões, para o resumo de "Questões" buscar os números de novo.
    const [questionsVersion, setQuestionsVersion] = useState(0);

    const questionGroups = [{ id: subject.id, title: subject.title, color: subject.color, topics: [{ id: topic.id, title }] }];

    const registerQuestions = async (entries: QuestionEntryInput[]) => {
        if (isBusy) return;
        setIsBusy(true);
        const toastId = "topic-sheet-questions";
        toast.loading("Registrando questões...", { id: toastId });
        try {
            const result = await createQuestionLogsAction(entries);
            if (result.success) {
                toast.success(result.message, { id: toastId });
                setQuestionsOpen(false);
                setQuestionsVersion((value) => value + 1);
                router.refresh();
            } else {
                toastError(describeFailure("Não foi possível registrar as questões", result.message), { id: toastId });
            }
        } catch (error) {
            toastError(describeFailure("Erro ao registrar as questões", error), { id: toastId, retry: () => void registerQuestions(entries) });
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <>
            <DialogHeader
                className="shrink-0 gap-3 px-5 pt-5 pb-4"
                style={{ backgroundImage: `linear-gradient(to bottom, color-mix(in oklab, ${subject.color} 20%, transparent), transparent)` }}
            >
                <p className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: subject.color }} />
                    <span className="truncate">{topic.parentTitle ? `${subject.title} › ${topic.parentTitle}` : subject.title}</span>
                </p>

                <DialogTitle className="flex items-start gap-2.5 text-xl leading-snug">
                    {manage && !topic.isContainer ? (
                        <PriorityPicker key={priority} compact topicId={topic.id} priority={priority} onChange={setPriority} />
                    ) : (
                        <PriorityMark priority={priority} className="mt-1.5" />
                    )}
                    <span className="min-w-0 flex-1 pt-0.5 wrap-break-word">{title}</span>
                    <TopicActions topic={topic} title={title} onRenamed={setTitle} onDeleted={onClose} />
                </DialogTitle>
                <DialogDescription className="sr-only">Detalhes do assunto: situação, revisões, material de estudo e questões.</DialogDescription>

                <StatusControl topic={topic} onMove={onMove} />
            </DialogHeader>

            <div role="tablist" aria-label="Seções do assunto" className="mx-5 grid shrink-0 grid-cols-4 gap-1 rounded-xl border bg-foreground/4 p-1 text-xs">
                {TABS.filter(([key]) => !topic.isContainer || key !== "material").map(([key, label, Icon]) => (
                    <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                        className={cn("flex flex-col items-center gap-1 rounded-lg py-1.5 transition-colors", tab === key ? "bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:text-foreground")}>
                        <Icon className="size-4" aria-hidden />
                        {label}
                    </button>
                ))}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
                {/* A aba de estudo fica montada: é ela que conta as questões erradas pendentes. */}
                <div role="tabpanel" className={cn("flex flex-col gap-6", tab !== "study" && "hidden")}>
                    {manage && !topic.isContainer && (
                        <DifficultyHint topicId={topic.id} priority={priority} onApplied={setPriority} version={questionsVersion} />
                    )}
                    <LastStudied topic={topic} version={questionsVersion} />
                    <ReviewsSection topic={{ ...topic, priority }} manage={manage} wrongPending={wrongPending} />
                    <QuestionsSection topicId={topic.id} version={questionsVersion} />
                    <WrongQuestionsSection topicId={topic.id} topicTitle={title} onPendingChange={setWrongPending} />
                </div>
                {tab === "material" && (
                    <div role="tabpanel" className="flex flex-col gap-5">
                        <MaterialSection topic={topic} />
                        {manage && <MaterialEditor key={topic.link} topic={topic} />}
                    </div>
                )}
                {tab === "notes" && <div role="tabpanel"><NotesTab key={contentVersion} topic={topic} title={title} /></div>}
                {tab === "cards" && <div role="tabpanel"><FlashcardsTab key={contentVersion} topic={topic} title={title} /></div>}
            </div>

            <footer className="flex shrink-0 flex-col gap-2 border-t px-5 py-4">
                <div className="grid grid-cols-3 gap-2">
                    <Button type="button" variant="secondary" size="sm" className="min-w-0 max-sm:h-auto max-sm:flex-col max-sm:gap-0.5 max-sm:py-1.5 max-sm:text-xs" onClick={() => setQuestionsOpen(true)}>
                        <ClipboardCheck aria-hidden />
                        <span className="truncate">Questões</span>
                    </Button>
                    <Button type="button" variant="secondary" size="sm" className="min-w-0 max-sm:h-auto max-sm:flex-col max-sm:gap-0.5 max-sm:py-1.5 max-sm:text-xs" onClick={() => setNoteOpen(true)}>
                        <StickyNote aria-hidden />
                        <span className="truncate">Anotação</span>
                    </Button>
                    <Button type="button" variant="secondary" size="sm" className="min-w-0 max-sm:h-auto max-sm:flex-col max-sm:gap-0.5 max-sm:py-1.5 max-sm:text-xs" onClick={() => setFlashOpen(true)}>
                        <Layers aria-hidden />
                        <span className="truncate">Flashcard</span>
                    </Button>
                </div>
                {!onSubjectPage && (
                    <div className="border-t border-border pt-3">
                        <Link href={`/materias/${subject.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-center")}>
                            <BookText aria-hidden />
                            Ir para a página da matéria
                        </Link>
                    </div>
                )}
            </footer>

            {flashOpen && (
                <AddFlashcardDialog
                    open
                    onOpenChange={(open) => {
                        setFlashOpen(open);
                        if (!open) setContentVersion((value) => value + 1);
                    }}
                    subjectTitle={subject.title}
                    subjectColor={subject.color}
                    topicTitle={title}
                />
            )}

            {noteOpen && (
                <CreateNoteDialog
                    subjectId={subject.id}
                    open
                    onOpenChange={setNoteOpen}
                    initialTitle={title}
                    initialTags={[]}
                    hideTrigger
                    onCreated={() => setContentVersion((value) => value + 1)}
                />
            )}

            <QuestionLogDialog
                open={questionsOpen}
                onOpenChange={setQuestionsOpen}
                title="Registrar questões"
                description="Informe quantas questões você fez e quantas acertou neste assunto."
                groups={questionGroups}
                defaultTopicId={topic.id}
                required
                submitLabel="Registrar"
                isBusy={isBusy}
                onSubmit={registerQuestions}
            />

        </>
    );
}

/** Mesma troca de coluna do quadro, agora a um toque do painel. Toda troca pede confirmação antes de ser aplicada. */
function StatusControl({ topic, onMove }: { topic: Topic; onMove: (topic: Topic, to: TopicStatus) => void }) {
    const [pendingStatus, setPendingStatus] = useState<TopicStatus | null>(null);
    const [confirmOpen, setConfirmOpen] = useState(false);

    // Guarda o destino mesmo depois de fechar o aviso, para o texto não sumir durante a animação.
    const target = pendingStatus ? getColumn(pendingStatus) : null;
    const current = getColumn(topic.status);
    const losesProgress = topic.status === "CONCLUIDO" && getReviewTimeline(topic).some((step) => step.concluded);

    function request(status: TopicStatus) {
        if (status === topic.status) return;
        setPendingStatus(status);
        setConfirmOpen(true);
    }

    function confirm() {
        setConfirmOpen(false);
        if (pendingStatus) onMove(topic, pendingStatus);
    }

    return (
        <>
            <div role="group" aria-label="Situação do assunto" className="grid grid-cols-3 gap-1 rounded-xl bg-foreground/6 p-1">
                {KANBAN_COLUMNS.map((column) => {
                    const selected = column.status === topic.status;
                    const Icon = column.icon;

                    return (
                        <button
                            key={column.status}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => request(column.status)}
                            className={cn(
                                "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                                selected
                                    ? cn("font-medium shadow-[inset_0_1px_0_var(--glass-edge)] ring-1 ring-(--glass-ring)", column.tone)
                                    : "text-muted-foreground hover:bg-foreground/6 hover:text-foreground"
                            )}
                        >
                            <Icon className="size-3.5 shrink-0" aria-hidden />
                            <span className="truncate">{column.title}</span>
                        </button>
                    );
                })}
            </div>

            <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <DialogContent showCloseButton={false}>
                    <DialogHeader>
                        <DialogTitle>Mudar para {target?.title}?</DialogTitle>
                        <DialogDescription>
                            {`“${getOwnTitle(topic)}” está em ${current.title}. Deseja mesmo trocar o status para ${target?.title}?`}
                            {losesProgress && " As datas e o progresso das revisões feitas serão apagados."}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirmOpen(false)}>
                            Cancelar
                        </Button>
                        <Button onClick={confirm}>Confirmar</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
    return (
        <div className="mb-3 flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold">{children}</h3>
            {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
        </div>
    );
}

const PERFORMANCE_CHOICES: { value: ReviewPerformance; label: string; className: string }[] = [
    { value: "ERROU", label: "Muito difícil", className: "hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-700 dark:hover:text-red-300" },
    { value: "DIFICIL", label: "Difícil", className: "hover:border-orange-500/40 hover:bg-orange-500/15 hover:text-orange-700 dark:hover:text-orange-300" },
    { value: "BOM", label: "Bom", className: "hover:border-emerald-500/40 hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300" },
    { value: "FACIL", label: "Fácil", className: "hover:border-blue-500/40 hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-blue-300" },
];

// Espelha as regras do backend (e da página de Revisões): em quantos dias volta a próxima revisão.
const NEXT_REVIEW_DAYS: Record<1 | 2, Record<ReviewPerformance, number>> = {
    1: { ERROU: 2, DIFICIL: 4, BOM: 7, FACIL: 12 },
    2: { ERROU: 7, DIFICIL: 15, BOM: 30, FACIL: 45 },
};

function getNextReviewDays(topic: Topic, number: 1 | 2 | 3, performance: ReviewPerformance): number | null {
    if (number === 3) {
        return recurringIntervals(topic.reviewInterval, topic.reviewSpacing, topic.reviewCustom, topic.reviewBoost === false ? "NORMAL" : topic.priority)[performance];
    }

    const target = number === 1 ? topic.reviews.second : topic.reviews.third;
    return target.concluded ? null : NEXT_REVIEW_DAYS[number][performance];
}

const formatShortDate = (value: string) => new Date(value).toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" });

/** Primeira revisão não concluída, quando ela ficou sem data (assunto concluído sem agendamento). */
function getUndatedReview(topic: Topic): 1 | 2 | 3 | null {
    if (topic.status !== "CONCLUIDO" || !topic.reviews) return null;

    const index = [topic.reviews.first, topic.reviews.second, topic.reviews.third].findIndex((review) => review && !review.concluded);
    const review = [topic.reviews.first, topic.reviews.second, topic.reviews.third][index];
    return review && !review.date ? ((index + 1) as 1 | 2 | 3) : null;
}

/** Revisão que vence hoje (ou está atrasada): avalia a dificuldade e conclui ali mesmo. */
function DueReviewCard({ topic, wrongPending }: { topic: Topic; wrongPending: number }) {
    // Sem data, a revisão aparece como atrasada na lista de Revisões: aqui também dá para concluir.
    const undated = getUndatedReview(topic);
    const due = getDueReview(topic) ?? (undated ? { number: undated, overdueDays: null } : null);
    const [isSaving, setIsSaving] = useState(false);
    const [finished, setFinished] = useState(false);
    const { limit, load } = useReviewLimit();

    if (!due || finished) return null;

    async function conclude(performance: ReviewPerformance) {
        if (!due || isSaving) return;
        const toastId = "topic-sheet-review";
        setIsSaving(true);

        try {
            toast.loading("Concluindo revisão...", { id: toastId });
            const result = await changeReviewStatus(topic.id, `review${due.number}`, true, performance);

            if (!result.success) {
                toastError(describeFailure("Não foi possível concluir a revisão", result.error), { id: toastId, retry: () => void conclude(performance) });
                return;
            }

            setFinished(true);
            const next = result.nextReview;
            toast.success(next ? `Revisão concluída! Próxima em ${next.days} dias (${formatShortDate(next.date)}).` : "Revisão concluída!", { id: toastId });
        } catch (error) {
            toastError(describeFailure("Erro ao concluir a revisão", error), { id: toastId, retry: () => void conclude(performance) });
        } finally {
            setIsSaving(false);
        }
    }

    const when = due.overdueDays === null ? "sem data marcada" : due.overdueDays === 0 ? "vence hoje" : `atrasada há ${due.overdueDays} ${due.overdueDays === 1 ? "dia" : "dias"}`;

    return (
        <div className="mb-4 rounded-xl border border-primary/30 bg-primary/8 p-3">
            <p className="text-sm font-medium">
                {due.number}ª revisão {when}
            </p>
            {wrongPending > 0 && (
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                    Antes de avaliar, refaça {wrongPending === 1 ? "a questão errada" : `as ${wrongPending} questões erradas`} deste assunto (em “Questões erradas”, abaixo).
                </p>
            )}
            <p className="mt-0.5 text-xs text-muted-foreground">Como foi revisar este assunto?</p>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {PERFORMANCE_CHOICES.map((choice) => {
                    const idealDays = getNextReviewDays(topic, due.number, choice.value);
                    const days = idealDays === null ? null : placeReviewDays({ idealDays, limit, load, topic, skipSlots: SKIPPED_SLOTS[due.number] });
                    const isShifted = days !== null && idealDays !== null && days > idealDays;

                    return (
                    <button
                        key={choice.value}
                        type="button"
                        disabled={isSaving}
                        onClick={() => void conclude(choice.value)}
                        className={cn(
                            "flex h-11 cursor-pointer flex-col items-center justify-center rounded-lg border bg-background/40 px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50",
                            choice.className
                        )}
                    >
                        {choice.label}
                        {days !== null && (
                            <span
                                title={isShifted ? `Ajustado pelo limite diário: o dia ideal (em ${idealDays} dias) já está cheio.` : undefined}
                                className={cn("text-[11px] font-normal", isShifted ? "font-semibold text-amber-700 dark:text-amber-300" : "opacity-70")}
                            >
                                {days} {days === 1 ? "dia" : "dias"}
                            </span>
                        )}
                    </button>
                    );
                })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">O número abaixo de cada opção é em quantos dias a próxima revisão volta.{limit ? " Em amarelo: adiado pelo limite diário." : ""}</p>
        </div>
    );
}

function ReviewsSection({ topic, manage, wrongPending }: { topic: Topic; manage: boolean; wrongPending: number }) {
    const [undoing, setUndoing] = useState<number | null>(null);

    async function undoReview(number: number) {
        const toastId = "undo-review";
        setUndoing(number);

        try {
            toast.loading("Desfazendo revisão...", { id: toastId });
            await changeReviewStatus(topic.id, `review${number}`, false);
            toast.success("Revisão desfeita!", { id: toastId });
        } catch {
            toast.error("Falha ao desfazer a revisão.", { id: toastId });
        } finally {
            setUndoing(null);
        }
    }

    if (topic.status !== "CONCLUIDO") {
        return (
            <section>
                <SectionTitle>Revisões</SectionTitle>
                <p className="text-sm text-balance text-muted-foreground">
                    {topic.status === "ESTUDANDO"
                        ? "Ao concluir este assunto, as revisões são agendadas para 1, 7 e 30 dias depois."
                        : "Depois de estudar e concluir, as revisões são agendadas para 1, 7 e 30 dias depois."}
                </p>
            </section>
        );
    }

    const steps = getReviewTimeline(topic);
    const done = steps.filter((step) => step.concluded).length;

    return (
        <section>
            <SectionTitle aside={`${done} de 3 feitas`}>Revisões</SectionTitle>

            <DueReviewCard key={done} topic={topic} wrongPending={wrongPending} />

            <ol className="flex flex-col">
                {steps.map((step, index) => (
                    <li key={step.number} className="relative flex gap-3 pb-4 last:pb-0">
                        {index < steps.length - 1 && (
                            <span
                                aria-hidden
                                className={cn("absolute top-6 bottom-0 left-[9.5px] w-px", step.concluded ? "bg-emerald-500/60" : "bg-foreground/15")}
                            />
                        )}
                        <span aria-hidden className={cn("relative z-10 mt-0.5 grid size-5 shrink-0 place-items-center rounded-full", NODE_STYLE[step.tone])}>
                            {step.concluded && <Check className="size-3" strokeWidth={3} />}
                        </span>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-3">
                                <p className="text-sm font-medium">{step.number}ª revisão</p>
                                <p className="shrink-0 text-xs text-muted-foreground">{step.interval}</p>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <p className={cn("text-xs", TEXT_STYLE[step.tone])}>
                                    {step.relative}
                                    {step.dateText && !step.concluded ? `, ${step.dateText}` : ""}
                                </p>
                                {manage && step.concluded && (
                                    <button
                                        type="button"
                                        disabled={undoing !== null}
                                        onClick={() => undoReview(step.number)}
                                        className="-my-1 inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors outline-none hover:bg-foreground/6 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <RotateCw className={cn("size-3", undoing === step.number && "animate-spin")} aria-hidden />
                                        Desfazer
                                    </button>
                                )}
                            </div>
                        </div>
                    </li>
                ))}
            </ol>

        </section>
    );
}

/** Só devolve o endereço se for http(s): um `javascript:` salvo como link não pode virar href. */
function parseSafeUrl(value: string | null | undefined): URL | null {
    if (!value) return null;

    try {
        const url = new URL(value.trim());
        return url.protocol === "http:" || url.protocol === "https:" ? url : null;
    } catch {
        return null;
    }
}

function MaterialSection({ topic }: { topic: Topic }) {
    const url = parseSafeUrl(topic.link);
    const attachments = topic.attachments ?? [];
    const empty = !url && attachments.length === 0;

    async function openAttachment(publicId: string) {
        const newTab = window.open("about:blank", "_blank");
        const toastId = "kanban-open-attachment";

        try {
            toast.loading("Abrindo anexo...", { id: toastId });
            const formData = new FormData();
            formData.append("topicId", topic.id);
            formData.append("public_id", publicId);

            const blob = (await openTopicAttachmentAction(formData)).blob;

            if (blob && newTab) {
                const objectUrl = URL.createObjectURL(blob);
                newTab.location.href = objectUrl;
                toast.success("Anexo aberto", { id: toastId });
                setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
            } else {
                newTab?.close();
                toast.error("Falha ao abrir o anexo", { id: toastId });
            }
        } catch {
            newTab?.close();
            toast.error("Falha ao abrir o anexo", { id: toastId });
        }
    }

    async function deleteAttachment(publicId: string) {
        const toastId = "delete-attachment";

        try {
            toast.loading("Excluindo anexo...", { id: toastId });
            const formData = new FormData();
            formData.append("topicId", topic.id);
            formData.append("public_id", publicId);
            formData.append("subject_id", topic.subject.id);

            await deleteAttachAction(formData);
            toast.success("Anexo excluído!", { id: toastId });
        } catch {
            toast.error("Falha ao excluir o anexo.", { id: toastId });
        }
    }

    return (
        <section>
            <SectionTitle aside={attachments.length > 0 ? `${attachments.length} ${attachments.length === 1 ? "anexo" : "anexos"}` : undefined}>
                Material de estudo
            </SectionTitle>

            {empty ? (
                <p className="text-sm text-muted-foreground">Nenhum link ou anexo neste assunto ainda. Adicione abaixo.</p>
            ) : (
                <div className="-mx-2 flex min-w-0 flex-col gap-0.5">
                    {url && (
                        <a
                            href={url.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-2 text-sm transition-colors outline-none hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/40"
                        >
                            <Link2 className="size-4 shrink-0 text-primary" aria-hidden />
                            <span className="min-w-0 flex-1">
                                <span className="block">Link do assunto</span>
                                <span className="block truncate text-xs text-muted-foreground">{url.hostname.replace(/^www\./, "")}</span>
                            </span>
                            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                            <span className="sr-only">(abre em outra aba)</span>
                        </a>
                    )}

                    {attachments.map((attachment) => (
                        <div key={attachment.id} className="flex min-w-0 items-center gap-0.5">
                            <button
                                type="button"
                                disabled={!attachment.public_id}
                                onClick={() => attachment.public_id && openAttachment(attachment.public_id)}
                                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition-colors outline-none hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <FileText className="size-4 shrink-0" style={{ color: topic.subject.color }} aria-hidden />
                                <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
                            </button>

                            {attachment.public_id && (
                                <>
                                    <button
                                        type="button"
                                        title="Baixar anexo"
                                        aria-label={`Baixar ${attachment.name}`}
                                        onClick={() => downloadTopicAttachment(topic.id, attachment.public_id!, attachment.name)}
                                        className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-foreground/6 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
                                    >
                                        <Download className="size-4" aria-hidden />
                                    </button>
                                    <button
                                        type="button"
                                        title="Excluir anexo"
                                        aria-label={`Excluir ${attachment.name}`}
                                        onClick={() => deleteAttachment(attachment.public_id!)}
                                        className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-destructive/10 hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/40"
                                    >
                                        <Trash2 className="size-4" aria-hidden />
                                    </button>
                                </>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}

type QuestionsState = { phase: "loading" } | { phase: "error" } | { phase: "ready"; stat: QuestionTopicStat | null };

// Último resultado buscado: ao reabrir o painel os números já aparecem (e são atualizados em seguida).
let cachedStats: Awaited<ReturnType<typeof getQuestionStatsAction>> | null = null;

const findStat = (stats: NonNullable<typeof cachedStats>, topicId: string): QuestionTopicStat | null =>
    stats.subjects.flatMap((subject) => subject.topics).find((item) => item.id === topicId) ?? null;

/** Quando o assunto foi estudado pela última vez: a revisão ou a questão mais recente. */
function LastStudied({ topic, version }: { topic: Topic; version: number }) {
    const [answeredAt, setAnsweredAt] = useState<string | null>(() => (cachedStats ? findStat(cachedStats, topic.id)?.lastAnsweredAt ?? null : null));

    useEffect(() => {
        let cancelled = false;
        getQuestionStatsAction()
            .then((stats) => {
                cachedStats = stats;
                if (!cancelled) setAnsweredAt(findStat(stats, topic.id)?.lastAnsweredAt ?? null);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [topic.id, version]);

    const at = lastStudiedAt(topic.lastReviewedAt, answeredAt);
    const date = at ? new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" }).format(new Date(at)) : null;

    return (
        <p className="-mb-2 flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="size-4 shrink-0" aria-hidden />
            {at ? (
                <span>
                    Último estudo <span className="font-medium text-foreground">{formatRelativeTime(at)}</span> · {date}
                </span>
            ) : (
                <span>Ainda sem estudo registrado (nenhuma revisão ou questão).</span>
            )}
        </p>
    );
}

function QuestionsSection({ topicId, version }: { topicId: string; version: number }) {
    const [state, setState] = useState<QuestionsState>(() => (cachedStats ? { phase: "ready", stat: findStat(cachedStats, topicId) } : { phase: "loading" }));

    useEffect(() => {
        let cancelled = false;

        getQuestionStatsAction()
            .then((stats) => {
                cachedStats = stats;
                if (!cancelled) setState({ phase: "ready", stat: findStat(stats, topicId) });
            })
            .catch(() => {
                if (!cancelled) setState((current) => (current.phase === "ready" ? current : { phase: "error" }));
            });

        return () => {
            cancelled = true;
        };
    }, [topicId, version]);

    return (
        <section aria-busy={state.phase === "loading"}>
            <SectionTitle>Questões</SectionTitle>

            {/* Mesmo formato e altura do resumo, para o painel não mudar de tamanho quando os números chegam. */}
            {state.phase === "loading" && (
                <div className="flex flex-col gap-2.5" aria-label="Carregando questões">
                    <div className="flex h-8 items-center">
                        <div className="h-6 w-24 animate-pulse rounded bg-foreground/10" />
                    </div>
                    <div className="h-2 w-full animate-pulse rounded-full bg-foreground/10" />
                    <div className="flex h-10 flex-col justify-center gap-1.5">
                        <div className="h-3.5 w-full animate-pulse rounded bg-foreground/10" />
                        <div className="h-3.5 w-2/3 animate-pulse rounded bg-foreground/10" />
                    </div>
                </div>
            )}

            {state.phase === "error" && <p className="text-sm text-muted-foreground">Não foi possível carregar o desempenho deste assunto.</p>}

            {state.phase === "ready" && (!state.stat || state.stat.total === 0) && (
                <p className="text-sm text-balance text-muted-foreground">
                    Nenhuma questão registrada neste assunto. Use “Registrar questões” abaixo.
                </p>
            )}

            {state.phase === "ready" && state.stat && state.stat.total > 0 && <QuestionSummary stat={state.stat} />}
        </section>
    );
}

function QuestionSummary({ stat }: { stat: QuestionTopicStat }) {
    const lastDate = stat.lastAnsweredAt
        ? new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" }).format(new Date(stat.lastAnsweredAt))
        : null;

    return (
        <div className="flex flex-col gap-2.5">
            <div className="flex items-baseline gap-2">
                <span className="font-heading text-2xl font-semibold tabular-nums">{Math.round(stat.percent)}%</span>
                <span className="text-sm text-muted-foreground">de acerto</span>
            </div>

            <div
                role="img"
                aria-label={`${stat.correct} acertos e ${stat.wrong} erros`}
                className="flex h-2 overflow-hidden rounded-full bg-destructive/25"
            >
                <span className="bg-primary" style={{ width: `${stat.percent}%` }} />
            </div>

            <p className="text-sm text-muted-foreground">
                {stat.correct} {stat.correct === 1 ? "acerto" : "acertos"} e {stat.wrong} {stat.wrong === 1 ? "erro" : "erros"} em {stat.total}{" "}
                {stat.total === 1 ? "questão" : "questões"}, somando {stat.sessions} {stat.sessions === 1 ? "sessão" : "sessões"}.
                {lastDate ? ` Última em ${lastDate}.` : ""}
            </p>
        </div>
    );
}
