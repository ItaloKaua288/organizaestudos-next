"use client";

import { getSubjectSummaryAction, type SubjectSummary } from "@/actions/subject-summary.actions";
import { createTopicAction } from "@/actions/topics.actions";
import { formatPercent, getLevel } from "@/app/(private)/desempenho/components/performance-utils";
import { analyzeTopic } from "@/app/(private)/desempenho/components/topic-trend";
import { KanbanTopicSheet } from "@/app/(private)/kanban/components/kanban-topic-sheet";
import { TopicInsight } from "@/app/(private)/materias/[id]/components/topic-insight";
import { CreateNoteDialog } from "@/components/Create-note-dialog";
import { ReviewItem } from "@/components/reviewSection";
import { PriorityMark } from "@/components/topic-priority";
import { useTopicStatusChange } from "@/components/topic-sheet-trigger";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeTime } from "@/lib/relative-time";
import { getDueReview, reviewDayNumber, todayDayNumberBR } from "@/lib/review-due";
import { buildSchedule, formatDuration } from "@/lib/subject-schedule";
import { describeFailure, toastError } from "@/lib/toast-feedback";
import { sortTopicsHierarchically } from "@/lib/topic-tree";
import { cn } from "@/lib/utils";
import type { Topic } from "@/types/topic";
import {
    BookText, CalendarClock, CheckCircle2, CircleDot, CircleHelp, Clock, Flag, Folder, History,
    Paperclip, Pin, Plus, RotateCcw, StickyNote,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import toast from "react-hot-toast";

type TopicDetailDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    subject: { id: string; title: string; color: string } | null;
    /** Primeiro assunto pendente, destacado no topo do resumo. */
    pendingTopicId?: string;
    /** Muda quando a página recebe dados novos do servidor: o resumo é recarregado. */
    refreshKey?: unknown;
};

/** Resumo da matéria: o conteúdo da página de detalhes, simplificado, sem sair do ciclo. */
export function TopicDetailDialog({ open, onOpenChange, subject, pendingTopicId, refreshKey }: TopicDetailDialogProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-2xl">
                {subject && <SummaryBody key={subject.id} subject={subject} pendingTopicId={pendingTopicId} refreshKey={refreshKey} />}
            </DialogContent>
        </Dialog>
    );
}

type Tab = "assuntos" | "notas" | "revisoes" | "estudados";

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const formatDay = (isoDay: string) => `${isoDay.slice(8, 10)}/${isoDay.slice(5, 7)}`;

function Tile({ icon, label, value, hint, valueClass }: { icon: ReactNode; label: string; value: ReactNode; hint?: ReactNode; valueClass?: string }) {
    return (
        <div className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-foreground/5 px-3 py-2">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">{icon}{label}</span>
            <span className={cn("truncate font-semibold leading-tight tabular-nums", valueClass)}>{value}</span>
            {hint && <span className="truncate text-xs text-muted-foreground">{hint}</span>}
        </div>
    );
}

const Empty = ({ children }: { children: ReactNode }) => (
    <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>
);

function SummaryBody({ subject, pendingTopicId, refreshKey }: { subject: NonNullable<TopicDetailDialogProps["subject"]>; pendingTopicId?: string; refreshKey?: unknown }) {
    const [data, setData] = useState<SubjectSummary | null>(null);
    const [failed, setFailed] = useState(false);
    const [tab, setTab] = useState<Tab>("assuntos");
    const [openTopicId, setOpenTopicId] = useState<string | null>(null);
    const [isNoteOpen, setIsNoteOpen] = useState(false);
    const [newTopic, setNewTopic] = useState("");
    const [isAdding, setIsAdding] = useState(false);
    const [version, setVersion] = useState(0);
    const changeTopicStatus = useTopicStatusChange();

    const reload = useCallback(() => setVersion((value) => value + 1), []);

    useEffect(() => {
        let cancelled = false;
        getSubjectSummaryAction(subject.id)
            .then((result) => {
                if (cancelled) return;
                setData(result);
                setFailed(false);
            })
            .catch(() => { if (!cancelled) setFailed(true); });
        return () => { cancelled = true; };
    }, [subject.id, refreshKey, version]);

    // `order` é relativo aos irmãos: a ordenação precisa respeitar a hierarquia.
    const topics = sortTopicsHierarchically(data?.subject.topics ?? []);
    const countable = topics.filter((topic) => !topic.isContainer);
    const done = countable.filter((topic) => topic.status === "CONCLUIDO").length;
    const percentDone = countable.length === 0 ? 0 : Math.round((done / countable.length) * 100);
    const fullTitle = (topic: Topic) => (topic.parentTitle ? `${topic.parentTitle} › ${topic.title}` : topic.title);

    const statById = new Map((data?.stats?.topics ?? []).map((item) => [item.id, item]));
    const evolutionOf = (topicId: string) => {
        const points = (data?.topicDaily ?? []).filter((point) => point.topicId === topicId);
        return points.length > 0 ? analyzeTopic(points) : undefined;
    };
    const studied = countable
        .flatMap((topic) => {
            const at = statById.get(topic.id)?.lastAnsweredAt;
            return at ? [{ topic, at }] : [];
        })
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    // Uma revisão pendente por assunto concluído: a primeira ainda não feita.
    const reviews = countable
        .flatMap((topic) => {
            if (topic.status !== "CONCLUIDO" || !topic.reviews) return [];
            const list = [topic.reviews.first, topic.reviews.second, topic.reviews.third];
            const index = list.findIndex((review) => review && !review.concluded && review.date);
            const day = index >= 0 ? reviewDayNumber(list[index].date) : null;
            return day === null ? [] : [{ topic, number: index + 1, day, date: new Date(list[index].date).toISOString().slice(0, 10) }];
        })
        .sort((a, b) => a.day - b.day);
    const dueCount = countable.filter((topic) => getDueReview(topic) !== null).length;
    const overdueCount = reviews.filter((review) => review.day < todayDayNumberBR()).length;

    const schedule = buildSchedule(data?.subject.timelines);
    const answered = data?.stats && data.stats.total > 0 ? data.stats : null;
    const examDays = data?.examDate ? (reviewDayNumber(data.examDate) ?? 0) - todayDayNumberBR() : null;
    const notes = [...(data?.subject.notes ?? [])].sort((a, b) => Number(b.is_pined) - Number(a.is_pined));

    const pendingTopic = countable.find((topic) => topic.id === pendingTopicId);
    const openTopic = countable.find((topic) => topic.id === openTopicId);

    const addTopic = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!newTopic.trim() || isAdding) return;
        setIsAdding(true);
        try {
            const formData = new FormData();
            formData.append("subject_id", subject.id);
            formData.append("title", newTopic.trim());
            await createTopicAction(formData);
            toast.success("Assunto criado");
            setNewTopic("");
            reload();
        } catch (error) {
            toastError(describeFailure("Falha ao criar o assunto", error));
        } finally {
            setIsAdding(false);
        }
    };

    const tabs: [Tab, string, number][] = [
        ["assuntos", "Assuntos", countable.length],
        ["notas", "Notas", notes.length],
        ["revisoes", "Revisões", reviews.length],
        ["estudados", "Estudados", studied.length],
    ];

    return (
        <>
            <DialogHeader
                className="shrink-0 gap-2 px-5 pt-5 pb-3"
                style={{ backgroundImage: `linear-gradient(to bottom, color-mix(in oklab, ${subject.color} 20%, transparent), transparent)` }}
            >
                <DialogTitle className="flex min-w-0 items-center gap-2.5 pr-8 text-xl leading-snug">
                    <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: subject.color }} />
                    <span className="min-w-0 break-words">{subject.title}</span>
                </DialogTitle>
                {pendingTopic && (
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => setOpenTopicId(pendingTopic.id)}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2.5 text-left text-sm transition-colors hover:bg-primary/15 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                    >
                        <BookText aria-hidden className="size-4 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1 break-words">Assunto a estudar: <span className="font-medium">{fullTitle(pendingTopic)}</span></span>
                    </button>
                )}
                <DialogDescription>
                    {!data ? "Carregando o resumo da matéria…" : countable.length === 0 ? "Nenhum assunto cadastrado ainda." : `${done} de ${countable.length} ${countable.length === 1 ? "assunto concluído" : "assuntos concluídos"} (${percentDone}%)`}
                </DialogDescription>
                <div role="progressbar" aria-label="Progresso da matéria" aria-valuenow={percentDone} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
                    <div className="h-full rounded-full" style={{ width: `${percentDone}%`, backgroundColor: subject.color }} />
                </div>
            </DialogHeader>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
                {failed && !data ? (
                    <div className="flex flex-col items-center gap-3 py-8 text-sm">
                        <p className="text-muted-foreground">Não foi possível carregar o resumo.</p>
                        <Button variant="outline" size="sm" onClick={reload}>Tentar de novo</Button>
                    </div>
                ) : !data ? (
                    <div className="flex flex-col gap-2 pt-1">
                        <Skeleton className="h-16 w-full" />
                        <Skeleton className="h-9 w-full" />
                        <Skeleton className="h-40 w-full" />
                    </div>
                ) : (
                    <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <Tile
                                icon={<CircleHelp aria-hidden className="size-3.5" />}
                                label="Acerto"
                                value={answered ? formatPercent(answered.percent) : "—"}
                                valueClass={answered ? getLevel(answered.percent).text : undefined}
                                hint={answered ? `${answered.correct} de ${answered.total} questões` : "sem questões"}
                            />
                            <Tile
                                icon={<RotateCcw aria-hidden className="size-3.5" />}
                                label="Revisões hoje"
                                value={dueCount}
                                hint={overdueCount > 0 ? `${overdueCount} ${overdueCount === 1 ? "atrasada" : "atrasadas"}` : reviews[0] ? `próxima em ${formatDay(reviews[0].date)}` : "nenhuma marcada"}
                            />
                            <Tile
                                icon={<CalendarClock aria-hidden className="size-3.5" />}
                                label="Próxima sessão"
                                value={schedule.next ? (schedule.next.inDays === 0 ? "Hoje" : schedule.next.inDays === 1 ? "Amanhã" : formatDay(schedule.next.date)) : "—"}
                                hint={schedule.next ? `${schedule.next.session.start} às ${schedule.next.session.end}` : "sem horário"}
                            />
                            <Tile
                                icon={<Flag aria-hidden className="size-3.5" />}
                                label="Prova"
                                value={data.examDate ? formatDay(data.examDate) : "—"}
                                hint={examDays === null ? "sem data" : examDays > 0 ? `faltam ${examDays} dias` : examDays === 0 ? "é hoje" : "já passou"}
                            />
                        </div>

                        {schedule.sessions.length > 0 && (
                            <p className="text-xs text-muted-foreground">
                                <span className="font-medium text-foreground">{formatDuration(schedule.weeklyMinutes)}</span> por semana:{" "}
                                {schedule.sessions.map((session) => `${WEEKDAY_SHORT[session.dayIndex]} ${session.start}–${session.end}`).join(" · ")}
                            </p>
                        )}

                        <div role="tablist" aria-label="Seções da matéria" className="flex gap-1 rounded-xl border border-border bg-foreground/4 p-1 text-sm">
                            {tabs.map(([key, label, count]) => (
                                <button
                                    key={key}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === key}
                                    onClick={() => setTab(key)}
                                    className={cn(
                                        "flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-1 py-1.5 transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none max-sm:flex-col max-sm:gap-0 max-sm:text-xs",
                                        tab === key ? "bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    {label} <span className="text-xs tabular-nums opacity-70">{count}</span>
                                </button>
                            ))}
                        </div>

                        <div role="tabpanel">
                            {tab === "assuntos" && (
                                <div className="flex flex-col gap-1">
                                    {studied[0] && (
                                        <p className="flex min-w-0 items-center gap-1.5 pb-1 text-xs text-muted-foreground">
                                            <History aria-hidden className="size-3.5 shrink-0" />
                                            <span className="min-w-0 truncate">Último estudado: <span className="font-medium text-foreground">{fullTitle(studied[0].topic)}</span></span>
                                            <span className="shrink-0">· {formatRelativeTime(studied[0].at)}</span>
                                        </p>
                                    )}
                                    {topics.map((topic) => {
                                        if (topic.isContainer) {
                                            return (
                                                <p key={topic.id} className="flex items-center gap-2 px-2 pt-2 pb-0.5 text-sm font-semibold">
                                                    <Folder aria-hidden className="size-4 shrink-0" style={{ color: subject.color }} />
                                                    <span className="min-w-0 flex-1 break-words">{topic.title}</span>
                                                    <span className="text-xs font-normal tabular-nums text-muted-foreground">{topic.subtopicsDone ?? 0}/{topic.subtopicsTotal ?? 0}</span>
                                                </p>
                                            );
                                        }
                                        const StatusIcon = topic.status === "CONCLUIDO" ? CheckCircle2 : topic.status === "ESTUDANDO" ? CircleDot : Clock;
                                        return (
                                            <button
                                                key={topic.id}
                                                type="button"
                                                aria-haspopup="dialog"
                                                onClick={() => setOpenTopicId(topic.id)}
                                                className={cn(
                                                    "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none",
                                                    topic.parentId && "ml-5"
                                                )}
                                            >
                                                <StatusIcon
                                                    aria-label={topic.status === "CONCLUIDO" ? "Concluído" : topic.status === "ESTUDANDO" ? "Estudando" : "Pendente"}
                                                    className={cn("size-4 shrink-0", topic.status === "CONCLUIDO" ? "text-emerald-500" : topic.status === "ESTUDANDO" ? "text-amber-500" : "text-muted-foreground")}
                                                />
                                                <span className="min-w-0 flex-1 break-words">{topic.title}</span>
                                                <PriorityMark priority={topic.priority} />
                                                {topic.attachments.length > 0 && (
                                                    <span className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground" title="Anexos">
                                                        <Paperclip aria-hidden className="size-3" />{topic.attachments.length}
                                                    </span>
                                                )}
                                                <TopicInsight performance={statById.get(topic.id)} evolution={evolutionOf(topic.id)} />
                                            </button>
                                        );
                                    })}
                                    {topics.length === 0 && <Empty>Adicione o primeiro assunto abaixo.</Empty>}
                                    <form onSubmit={addTopic} className="flex gap-2 pt-1">
                                        <Input value={newTopic} onChange={(event) => setNewTopic(event.target.value)} placeholder="Novo assunto" aria-label="Novo assunto" className="min-w-0 flex-1" />
                                        <Button type="submit" variant="outline" size="icon" aria-label="Adicionar assunto" disabled={isAdding || !newTopic.trim()}><Plus /></Button>
                                    </form>
                                </div>
                            )}

                            {tab === "notas" && (
                                <div className="flex flex-col gap-1">
                                    {notes.map((note) => (
                                        <Link
                                            key={note.id}
                                            href={`/materias/${subject.id}?tab=notas&nota=${note.id}`}
                                            className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-sm transition-colors hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                                        >
                                            {note.is_pined ? <Pin aria-label="Fixada" className="size-4 shrink-0 text-primary" /> : <StickyNote aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
                                            <span className="min-w-0 flex-1 truncate">{note.title}</span>
                                            {note.tags?.slice(0, 2).map((tag) => <span key={tag} className="shrink-0 text-xs text-muted-foreground max-sm:hidden">#{tag}</span>)}
                                        </Link>
                                    ))}
                                    {notes.length === 0 && <Empty>Nenhuma nota nesta matéria.</Empty>}
                                    <Button variant="outline" size="sm" className="mt-1 self-start" onClick={() => setIsNoteOpen(true)}><Plus /> Nova nota</Button>
                                </div>
                            )}

                            {tab === "revisoes" && (
                                <div className="flex flex-col">
                                    {reviews.map(({ topic, number }) => (
                                        <ReviewItem key={topic.id} item={{ ...topic, title: fullTitle(topic) }} reviewIndex={number} />
                                    ))}
                                    {reviews.length === 0 && <Empty>Nenhuma revisão pendente.</Empty>}
                                </div>
                            )}

                            {tab === "estudados" && (
                                <div className="flex flex-col gap-1">
                                    {studied.map(({ topic, at }) => (
                                        <button
                                            key={topic.id}
                                            type="button"
                                            aria-haspopup="dialog"
                                            onClick={() => setOpenTopicId(topic.id)}
                                            className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                                        >
                                            <span className="min-w-0 flex-1">
                                                <span className="block break-words">{fullTitle(topic)}</span>
                                                <span className="block text-xs text-muted-foreground">{formatRelativeTime(at)}</span>
                                            </span>
                                            <TopicInsight performance={statById.get(topic.id)} evolution={evolutionOf(topic.id)} />
                                        </button>
                                    ))}
                                    {studied.length === 0 && <Empty>Nenhum assunto com questões registradas.</Empty>}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <footer className="flex shrink-0 border-t px-5 py-3">
                <Link href={`/materias/${subject.id}`} className={buttonVariants({ variant: "outline", size: "sm", className: "w-full" })}>
                    <BookText aria-hidden />
                    Ir para a página da matéria
                </Link>
            </footer>

            {/* Dentro do resumo para abrir por cima dele sem fechá-lo. */}
            {openTopic && (
                <KanbanTopicSheet
                    topic={openTopic}
                    open
                    onOpenChange={(next) => { if (!next) { setOpenTopicId(null); reload(); } }}
                    onMove={changeTopicStatus}
                    manage
                />
            )}
            {isNoteOpen && (
                <CreateNoteDialog
                    subjectId={subject.id}
                    open
                    onOpenChange={(next) => { if (!next) setIsNoteOpen(false); }}
                    onCreated={reload}
                    initialTags={[]}
                    hideTrigger
                />
            )}
        </>
    );
}
