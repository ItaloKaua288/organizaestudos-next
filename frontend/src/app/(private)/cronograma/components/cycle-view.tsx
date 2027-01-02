"use client"

import { describeFailure, toastError } from "@/lib/toast-feedback";
import {
    cancelCycleSessionAction,
    completeCycleSessionAction,
    deleteCycleAction,
    restartCycleLapAction,
    saveCycleAction,
    skipCycleSessionAction,
    undoCycleSessionAction,
    startCycleSessionAction,
} from "@/actions/cycle.actions";
import { QuestionLogDialog } from "@/components/question-log-dialog";
import { TopicSheetTrigger } from "@/components/topic-sheet-trigger";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { OverdueBadge } from "@/components/overdue-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Cycle, CycleActionResult, CycleSession } from "@/types/cycle";
import { QuestionEntryInput, QuestionTopicOption } from "@/types/question";
import { Subject } from "@/types/subject";
import { Topic } from "@/types/topic";
import { DndContext } from "@dnd-kit/core";
import { BookOpen, Check, ChevronDown, ChevronUp, History, Pencil, Play, Plus, RotateCcw, RotateCw, SkipForward, Trash2, Undo2, X } from "lucide-react";
import { Fragment, useRef, useState } from "react";
import toast from "react-hot-toast";
import { CycleDragGhost } from "./cycle-drag-ghost";
import { CycleEditor } from "./cycle-editor";
import { CycleSessionRow } from "./cycle-session-row";
import { CycleSwitcher } from "./cycle-switcher";
import { formatMinutes, TodayReview } from "./cycle-utils";
import { ReviewsDialog } from "./reviews-dialog";
import { SessionMarker } from "./session-marker";
import { TopicDetailDialog } from "./topic-detail-dialog";
import { KanbanTopicSheet } from "@/app/(private)/kanban/components/kanban-topic-sheet";
import { useTopicStatusChange } from "@/components/topic-sheet-trigger";
import { useCycleReorder } from "./use-cycle-reorder";

type CycleViewProps = {
    initialCycle: Cycle | null;
    subjects: Subject[];
    /** Primeiro assunto pendente de cada matéria (chave = id da matéria). */
    pendingTopicsBySubject: Record<string, Topic>;
    /** Todos os assuntos de cada matéria (chave = id da matéria), usados no registro de questões. */
    topicsBySubject: Record<string, QuestionTopicOption[]>;
    /** Revisões que vencem hoje. */
    todayReviews: TodayReview[];
};

const UPCOMING_LIMIT = 4;

export function CycleView({ initialCycle, subjects, pendingTopicsBySubject, topicsBySubject, todayReviews }: CycleViewProps) {
    const [cycle, setCycle] = useState<Cycle | null>(initialCycle);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [pendingConfirm, setPendingConfirm] = useState<{
        title: string;
        description: string;
        confirmLabel: string;
        destructive: boolean;
        action: () => Promise<CycleActionResult>;
        loading: string;
    } | null>(null);
    const [showUpcoming, setShowUpcoming] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [isQuestionsOpen, setIsQuestionsOpen] = useState(false);
    const [isReviewsOpen, setIsReviewsOpen] = useState(false);
    const [detailSubject, setDetailSubject] = useState<CycleSession["subject"] | null>(null);
    const [isTopicOpen, setIsTopicOpen] = useState(false);
    const changeTopicStatus = useTopicStatusChange();
    // Trava síncrona: setState é assíncrono, então dois cliques rápidos passariam sem isto.
    const lockRef = useRef(false);

    const run = async (action: () => Promise<CycleActionResult>, loadingMessage: string, onDone?: () => void): Promise<CycleActionResult | null> => {
        if (lockRef.current) return null;
        lockRef.current = true;
        setIsBusy(true);
        const toastId = "cycle-action";
        toast.loading(loadingMessage, { id: toastId });

        try {
            const result = await action();
            if (result.cycle !== undefined) setCycle(result.cycle);

            if (result.success) {
                toast.success(result.message, { id: toastId });
                onDone?.();
            } else if (result.stale) {
                toast(result.message, { id: toastId, icon: "ℹ️" });
            } else {
                toastError(describeFailure("Não foi possível atualizar o ciclo", result.message), {
                    id: toastId,
                    retry: () => void run(action, loadingMessage, onDone),
                });
            }

            return result;
        } catch (error) {
            toastError(describeFailure("Erro ao atualizar o ciclo", error), {
                id: toastId,
                retry: () => void run(action, loadingMessage, onDone),
            });
            return null;
        } finally {
            lockRef.current = false;
            setIsBusy(false);
        }
    };

    // Arrastar para reordenar: atualiza a tela na hora e salva a nova ordem; se falhar, volta a ordem anterior.
    const handleReorder = async (from: number, to: number) => {
        if (!cycle || lockRef.current || from === to) return;
        lockRef.current = true;
        setIsBusy(true);

        const previous = cycle;
        const next = [...cycle.sessions];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        setCycle({ ...cycle, sessions: next });

        try {
            const result = await saveCycleAction(next.map((s) => ({ id: s.id, subject_id: s.subject.id, duration: s.duration })));
            if (result.cycle) setCycle(result.cycle);
            if (result.success) {
                toast.success("Ordem do ciclo atualizada!", { id: "reorder-cycle" });
            } else {
                if (!result.cycle) setCycle(previous);
                toast.error(result.message, { id: "reorder-cycle" });
            }
        } catch {
            setCycle(previous);
            toast.error("Falha ao reordenar o ciclo.", { id: "reorder-cycle" });
        } finally {
            lockRef.current = false;
            setIsBusy(false);
        }
    };

    const { activeSession, sessions: listSessions, dndProps } = useCycleReorder(cycle?.sessions ?? [], handleReorder);

    const switcher = (
        <div className="flex items-center">
            <CycleSwitcher
                activeCycleId={cycle?.id ?? null}
                disabled={isBusy}
                onCycleChange={(next) => {
                    setCycle(next);
                    setShowUpcoming(false);
                    setShowHistory(false);
                }}
                onCycleCreated={(created) => {
                    setCycle(created);
                    setShowUpcoming(false);
                    setShowHistory(false);
                    setIsEditorOpen(true); // ciclo novo está vazio: já abre o editor para montar as sessões
                }}
            />
        </div>
    );

    const reviewsSection = (
        <Card id="revisoes-do-dia" className="scroll-mt-20">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <RotateCw className="h-4 w-4 text-muted-foreground" /> Revisões de hoje
                    <Badge variant="secondary">{todayReviews.length}</Badge>
                </CardTitle>
                <CardDescription>Assuntos para revisar hoje, incluindo os atrasados.</CardDescription>
            </CardHeader>
            <CardContent>
                {todayReviews.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhuma revisão para hoje nem atrasada. Volte amanhã ou continue o ciclo.</p>
                ) : (
                    <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
                        {todayReviews.map(({ topic, number, overdueDays }) => (
                            <TopicSheetTrigger
                                key={topic.id}
                                topic={topic}
                                className="flex h-auto w-full justify-start truncate rounded-xl border-transparent bg-transparent px-3 py-2 shadow-none hover:bg-foreground/6"
                            >
                                <span className="flex w-full items-center gap-2 truncate text-sm">
                                    <BookOpen className="h-3.5 w-3.5 shrink-0" color={topic.subject.color} />
                                    <span className="truncate">{topic.title}</span>
                                    {overdueDays > 0 && <OverdueBadge days={overdueDays} label="Atrasada" className="ml-auto shrink-0" />}
                                    <Badge variant="outline" className={overdueDays > 0 ? "shrink-0" : "ml-auto shrink-0"}>{number}ª revisão</Badge>
                                </span>
                            </TopicSheetTrigger>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );

    // Perfil sem ciclo, ou ciclo recém-criado ainda sem sessões: mostra o passo de montar o ciclo.
    if (!cycle || cycle.sessions.length === 0) {
        return (
            <section className="flex flex-col gap-4">
                {switcher}
                <Card className="max-w-xl">
                    <CardHeader>
                        <CardTitle>{cycle ? cycle.name : "Ciclo de estudos"}</CardTitle>
                        <CardDescription>
                            Monte uma sequência de matérias com a duração de cada sessão. O ciclo avança conforme você conclui
                            as sessões, sem depender de dias fixos: se você parar, continua exatamente de onde parou.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button onClick={() => setIsEditorOpen(true)} disabled={subjects.length === 0}>
                            <Plus className="h-4 w-4" /> {cycle ? "Montar ciclo" : "Criar ciclo"}
                        </Button>
                        {subjects.length === 0 && (
                            <p className="mt-2 text-sm text-muted-foreground">Cadastre ao menos uma matéria ativa para criar o ciclo.</p>
                        )}
                    </CardContent>
                </Card>
                {reviewsSection}
                <CycleEditor open={isEditorOpen} onOpenChange={setIsEditorOpen} cycle={cycle} subjects={subjects} onSaved={setCycle} />
            </section>
        );
    }

    const countedSessions = cycle.sessions.filter((s) => !s.inactive);
    const current = cycle.sessions.find((s) => s.id === cycle.currentSessionId) ?? null;
    const currentIndex = current ? countedSessions.findIndex((s) => s.id === current.id) : -1;

    // Próximas sessões em ordem circular a partir da atual; as que cruzam o fim já pertencem à próxima volta.
    const upcoming = current
        ? countedSessions
            .map((session, index) => {
                const offset = (index - currentIndex + countedSessions.length) % countedSessions.length;
                const open = session.status === "PENDENTE" || session.status === "EM_ANDAMENTO";
                return { session, offset, open, nextLap: index < currentIndex };
            })
            .filter(({ offset, open, nextLap }) => offset > 0 && (open || nextLap))
            .sort((a, b) => a.offset - b.offset)
            .slice(0, UPCOMING_LIMIT)
        : [];

    const totalMinutes = countedSessions.reduce((sum, s) => sum + s.duration, 0);
    const { completed, skipped, total, percent } = cycle.progress;
    const inactiveCount = cycle.sessions.length - countedSessions.length;

    // Sessão de revisão: não tem matéria nem assunto; mostra as revisões do dia no lugar do assunto.
    const isReviewSession = current?.kind === "REVISAO";
    const currentTopic = current && !isReviewSession ? pendingTopicsBySubject[current.subject.id] : undefined;
    const openReviews = () => setIsReviewsOpen(true);

    // Conclui a sessão atual (e o assunto pendente mostrado nela); com `questions`, também grava as questões feitas por assunto.
    // `markTopic` false = conclui a sessão sem concluir o assunto (ele continua pendente).
    const completeCurrent = async (questions?: QuestionEntryInput[], markTopic = true) => {
        if (!current) return;
        const topicId = markTopic ? currentTopic?.id : undefined;
        const result = await run(() => completeCycleSessionAction(current.id, cycle.lap, questions, topicId), "Concluindo sessão...");
        // Mantém o diálogo aberto só quando houve erro de validação, para o estudante corrigir os números.
        if (result && (result.success || result.stale)) setIsQuestionsOpen(false);
    };

    const confirmAndRun = (options: Omit<NonNullable<typeof pendingConfirm>, "destructive"> & { destructive?: boolean }) =>
        setPendingConfirm({ destructive: false, ...options });

    return (
        <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2 max-sm:grid max-sm:grid-cols-2 max-sm:[&>*]:w-full max-sm:[&>*]:justify-center max-sm:[&>div>button]:w-full max-sm:[&>div>button]:max-w-none max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
                {switcher}
                <Button variant="outline" size="sm" onClick={() => setIsEditorOpen(true)} disabled={isBusy}>
                    <Pencil className="h-4 w-4" /> Editar ciclo
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => confirmAndRun({
                        title: "Reiniciar a volta atual?",
                        description: "O progresso desta volta volta para zero e você recomeça na primeira sessão. O histórico é mantido.",
                        confirmLabel: "Reiniciar volta",
                        action: () => restartCycleLapAction(),
                        loading: "Reiniciando volta...",
                    })}
                >
                    <RotateCcw className="h-4 w-4" /> Reiniciar volta
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => confirmAndRun({
                        title: `Excluir o ciclo "${cycle.name}"?`,
                        description: "O ciclo e todo o seu histórico serão apagados. Os outros ciclos do perfil não são afetados. Essa ação não pode ser desfeita.",
                        confirmLabel: "Excluir ciclo",
                        destructive: true,
                        action: () => deleteCycleAction(),
                        loading: "Excluindo ciclo...",
                    })}
                >
                    <Trash2 className="h-4 w-4 text-destructive" /> Excluir ciclo
                </Button>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
                <Card className="lg:col-span-3">
                    <CardHeader>
                        <CardDescription className="flex items-center gap-2">
                            <span>{current?.status === "EM_ANDAMENTO" ? "Estudando agora" : "Próxima matéria a estudar"}</span>
                            <Badge variant="secondary">Volta {cycle.lap}</Badge>
                        </CardDescription>
                        {current ? (
                            <CardTitle className="text-2xl">
                                <button
                                    type="button"
                                    onClick={() => (isReviewSession ? openReviews() : setDetailSubject(current.subject))}
                                    title={isReviewSession ? "Ver as revisões de hoje" : "Ver resumo da matéria"}
                                    className="flex max-w-full cursor-pointer items-center gap-2 rounded-lg text-left transition-colors hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                                >
                                    <SessionMarker session={current} size="lg" />
                                    <span className="truncate">{current.subject.title}</span>
                                </button>
                            </CardTitle>
                        ) : (
                            <CardTitle className="text-lg">Nenhuma sessão disponível</CardTitle>
                        )}
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {current ? (
                            <>
                                <p className="text-sm text-muted-foreground">
                                    Duração planejada de <span className="font-medium text-foreground">{formatMinutes(current.duration)}</span>, sessão {currentIndex + 1} de {countedSessions.length}.
                                </p>

                                {isReviewSession ? (
                                    <div className="rounded-xl bg-foreground/5 p-1.5">
                                        {todayReviews.length === 0 ? (
                                            <p className="px-2 py-1.5 text-sm text-muted-foreground">Nenhuma revisão para hoje nem atrasada.</p>
                                        ) : (
                                            <div className="flex max-h-56 flex-col gap-0.5 overflow-y-auto">
                                                {todayReviews.map(({ topic, number, overdueDays }) => (
                                                    <TopicSheetTrigger
                                                        key={topic.id}
                                                        topic={topic}
                                                        className="flex h-auto w-full justify-start truncate rounded-lg border-transparent bg-transparent px-2 py-1.5 shadow-none hover:bg-foreground/6"
                                                    >
                                                        <span className="flex w-full items-center gap-2 truncate text-sm">
                                                            <BookOpen className="h-3.5 w-3.5 shrink-0" color={topic.subject.color} />
                                                            <span className="truncate">{topic.title}</span>
                                                            {overdueDays > 0 && <OverdueBadge days={overdueDays} label="Atrasada" className="ml-auto shrink-0" />}
                                                            <Badge variant="outline" className={overdueDays > 0 ? "shrink-0" : "ml-auto shrink-0"}>{number}ª revisão</Badge>
                                                        </span>
                                                    </TopicSheetTrigger>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => (currentTopic ? setIsTopicOpen(true) : setDetailSubject(current.subject))}
                                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl bg-foreground/5 px-3 py-2.5 text-left text-sm transition-colors hover:bg-foreground/8 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                                    >
                                        <BookOpen className="h-4 w-4 shrink-0" style={{ color: current.subject.color }} />
                                        <span className="truncate">
                                            {currentTopic
                                                ? <>Assunto: <span className="font-medium">{currentTopic.title}</span></>
                                                : <span className="text-muted-foreground">Sem assunto pendente nesta matéria</span>}
                                        </span>
                                    </button>
                                )}

                                <div className="flex flex-wrap gap-2">
                                    {current.status === "PENDENTE" && (
                                        <Button variant="outline" disabled={isBusy} onClick={() => run(() => startCycleSessionAction(current.id, cycle.lap), "Iniciando sessão...")}>
                                            <Play className="h-4 w-4" /> Iniciar
                                        </Button>
                                    )}
                                    <Button disabled={isBusy} onClick={() => (isReviewSession ? void completeCurrent(undefined, false) : setIsQuestionsOpen(true))}>
                                        <Check className="h-4 w-4" /> Concluir sessão
                                    </Button>
                                    {current.status === "EM_ANDAMENTO" && (
                                        <Button variant="outline" disabled={isBusy} onClick={() => run(() => cancelCycleSessionAction(current.id, cycle.lap), "Cancelando sessão...")}>
                                            <X className="h-4 w-4" /> Cancelar
                                        </Button>
                                    )}
                                    <Button variant="ghost" disabled={isBusy} onClick={() => run(() => skipCycleSessionAction(current.id, cycle.lap), "Pulando sessão...")}>
                                        <SkipForward className="h-4 w-4" /> Pular
                                    </Button>
                                    {cycle.lastFinished && (
                                        <Button
                                            variant="ghost"
                                            disabled={isBusy}
                                            title={`Desfazer: ${cycle.lastFinished.subjectTitle}`}
                                            onClick={() => confirmAndRun({
                                                title: `Desfazer ${cycle.lastFinished?.status === "PULADA" ? "o pulo" : "a conclusão"} de “${cycle.lastFinished?.subjectTitle}”?`,
                                                description: cycle.lastFinished?.status === "PULADA"
                                                    ? "A sessão volta a ser a atual."
                                                    : "A sessão volta a ser a atual. As questões registradas nela são removidas e, se ela marcou um assunto como concluído, ele volta ao status anterior (desde que ainda não tenha sido revisado).",
                                                confirmLabel: "Desfazer",
                                                action: () => undoCycleSessionAction(),
                                                loading: "Desfazendo sessão...",
                                            })}
                                        >
                                            <Undo2 className="h-4 w-4" /> Desfazer
                                        </Button>
                                    )}
                                </div>

                                <div>
                                    <Button variant="link" size="sm" className="px-0" onClick={() => setShowUpcoming((v) => !v)}>
                                        {showUpcoming ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                        {showUpcoming ? "Ocultar próximas sessões" : "Ver próximas sessões"}
                                    </Button>
                                    {showUpcoming && (
                                        <ol className="mt-1 space-y-0.5">
                                            {upcoming.length === 0 && (
                                                <li className="text-sm text-muted-foreground">Não há outras sessões no ciclo.</li>
                                            )}
                                            {upcoming.map(({ session, nextLap }) => (
                                                <li key={session.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm">
                                                    <SessionMarker session={session} />
                                                    <button type="button" onClick={() => (session.kind === "REVISAO" ? openReviews() : setDetailSubject(session.subject))} className="cursor-pointer truncate rounded-md text-left transition-colors hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none">
                                                        {session.subject.title}
                                                    </button>
                                                    <span className="tabular-nums text-muted-foreground">{formatMinutes(session.duration)}</span>
                                                    {nextLap && <Badge variant="outline">Volta {cycle.lap + 1}</Badge>}
                                                </li>
                                            ))}
                                        </ol>
                                    )}
                                </div>
                            </>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                Todas as matérias do ciclo estão desativadas. Reative uma matéria ou edite o ciclo.
                            </p>
                        )}
                    </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardDescription>Progresso da volta {cycle.lap}</CardDescription>
                        <CardTitle className="font-heading text-3xl tabular-nums">{percent}%</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <Progress value={percent} aria-label={`Volta ${cycle.lap}: ${percent}% concluída`} />
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                            <div>
                                <dt className="text-muted-foreground">Nesta volta</dt>
                                <dd className="font-medium tabular-nums">{completed} de {total} concluídas</dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">Total concluídas</dt>
                                <dd className="font-medium tabular-nums">{cycle.totalCompleted}</dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">Duração da volta</dt>
                                <dd className="font-medium tabular-nums">{formatMinutes(totalMinutes)}</dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">Puladas na volta</dt>
                                <dd className="font-medium tabular-nums">{skipped}</dd>
                            </div>
                        </dl>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Sessões do ciclo</CardTitle>
                    <CardDescription>A ordem abaixo é a ordem do ciclo. Segure a alça e arraste para reordenar.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                    <DndContext {...dndProps}>
                        <ol className="space-y-0.5">
                            {listSessions.map((session, index) => {
                                // Com "matérias por dia" > 0, cada grupo ganha um título e uma linha separadora.
                                const perDay = cycle.sessionsPerDay;
                                const startsDay = perDay > 0 && index % perDay === 0;
                                return (
                                    <Fragment key={session.id}>
                                        {startsDay && (
                                            <li
                                                role="presentation"
                                                className={cn("flex items-center gap-2 px-3 pb-1 pt-2 text-sm font-medium text-muted-foreground", index > 0 && "mt-2 border-t border-border pt-4")}
                                            >
                                                Dia {index / perDay + 1}
                                            </li>
                                        )}
                                        <CycleSessionRow
                                            session={session}
                                            index={index}
                                            isCurrent={session.id === cycle.currentSessionId}
                                            isBusy={isBusy}
                                            onOpenDetail={setDetailSubject}
                                            onOpenReviews={openReviews}
                                            reviewCount={todayReviews.length}
                                        />
                                    </Fragment>
                                );
                            })}
                        </ol>
                        <CycleDragGhost session={activeSession} />
                    </DndContext>

                    <p className="flex items-center gap-2 px-3 pt-3 text-xs text-muted-foreground">
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        Depois da última sessão, o ciclo recomeça na primeira (volta {cycle.lap + 1}).
                        {inactiveCount > 0 && ` ${inactiveCount} sessão(ões) de matérias desativadas são ignoradas.`}
                    </p>
                </CardContent>
            </Card>

            {reviewsSection}

            <Card>
                <CardHeader>
                    <Button variant="ghost" className="-ml-2 w-fit" onClick={() => setShowHistory((v) => !v)}>
                        <History className="h-4 w-4" />
                        <span className="font-medium">Histórico recente</span>
                        {showHistory ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>
                </CardHeader>
                {showHistory && (
                    <CardContent>
                        {cycle.history.length === 0 ? (
                            <p className="text-sm text-muted-foreground">Nenhuma sessão finalizada ainda. Conclua ou pule uma sessão para ela aparecer aqui.</p>
                        ) : (
                            <ul className="divide-y divide-border">
                                {cycle.history.map((item) => (
                                    <li key={item.id} className="flex items-center gap-3 py-2 text-sm">
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.subjectColor }} />
                                        <span className="flex-1 truncate">{item.subjectTitle || "Matéria removida"}</span>
                                        <span className="shrink-0 tabular-nums text-muted-foreground">{formatMinutes(item.duration)}</span>
                                        <Badge variant={item.status === "CONCLUIDA" ? "secondary" : "outline"}>
                                            {item.status === "CONCLUIDA" ? "Concluída" : "Pulada"}, volta {item.lap}
                                        </Badge>
                                        <span className="hidden sm:inline text-xs text-muted-foreground shrink-0">
                                            {new Date(item.finishedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                )}
            </Card>

            {current && !isReviewSession && (
                <QuestionLogDialog
                    open={isQuestionsOpen}
                    onOpenChange={setIsQuestionsOpen}
                    title="Concluir sessão"
                    description={`Quantas questões você fez e acertou em ${current.subject.title}? Isso gera seu % de acerto por assunto e por matéria. Se não fez questões, conclua sem registrar.`}
                    groups={[{ id: current.subject.id, title: current.subject.title, color: current.subject.color, topics: topicsBySubject[current.subject.id] ?? [] }]}
                    defaultTopicId={currentTopic?.id}
                    submitLabel="Concluir e registrar"
                    skipLabel="Concluir sem questões"
                    isBusy={isBusy}
                    toggleLabel={currentTopic ? `Marcar o assunto "${currentTopic.title}" como concluído` : undefined}
                    toggleDefaultChecked
                    onSubmit={(entries, markTopic) => completeCurrent(entries, markTopic)}
                    onSkip={(markTopic) => completeCurrent(undefined, markTopic)}
                />
            )}

            <ReviewsDialog open={isReviewsOpen} onOpenChange={setIsReviewsOpen} reviews={todayReviews} />

            <TopicDetailDialog
                open={detailSubject !== null}
                onOpenChange={(open) => { if (!open) setDetailSubject(null); }}
                subject={detailSubject}
                pendingTopicId={detailSubject ? pendingTopicsBySubject[detailSubject.id]?.id : undefined}
                refreshKey={pendingTopicsBySubject}
            />

            {/* "Assunto: …" da sessão atual abre direto o painel do assunto. */}
            {currentTopic && (
                <KanbanTopicSheet topic={currentTopic} open={isTopicOpen} onOpenChange={setIsTopicOpen} onMove={changeTopicStatus} manage />
            )}

            <CycleEditor open={isEditorOpen} onOpenChange={setIsEditorOpen} cycle={cycle} subjects={subjects} onSaved={setCycle} />

            <ConfirmDialog
                open={pendingConfirm !== null}
                onOpenChange={(open) => { if (!open) setPendingConfirm(null); }}
                title={pendingConfirm?.title ?? ""}
                description={pendingConfirm?.description ?? ""}
                confirmLabel={pendingConfirm?.confirmLabel}
                destructive={pendingConfirm?.destructive}
                onConfirm={() => {
                    if (pendingConfirm) void run(pendingConfirm.action, pendingConfirm.loading);
                }}
            />
        </section>
    );
}
