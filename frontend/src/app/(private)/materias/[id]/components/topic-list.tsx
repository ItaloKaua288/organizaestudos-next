"use client"

import { createQuestionLogsAction } from "@/actions/questions.actions";
import { analyzeTopic } from "@/app/(private)/desempenho/components/topic-trend";
import { normalizeText } from "@/app/(private)/desempenho/components/performance-utils";
import { CreateNoteDialog } from "@/components/Create-note-dialog";
import { QuestionLogDialog } from "@/components/question-log-dialog";
import { TopicDragOverlay, TopicRow } from "@/components/topic-row";
import { Input } from "@/components/ui/input";
import { useCollapsedFolders } from "@/hooks/use-collapsed-folders";
import { useTopicReorder } from "@/hooks/use-topic-reorder";
import { describeFailure, toastError } from "@/lib/toast-feedback";
import { formatRelativeTime } from "@/lib/relative-time";
import { cn } from "@/lib/utils";
import { QuestionEntryInput, QuestionTopicDailyPoint } from "@/types/question";
import { Subject } from "@/types/subject";
import { Topic, TopicStatus } from "@/types/topic";
import { isPrioritized } from "@/lib/topic-priority";
import { DndContext } from "@dnd-kit/core";
import { Flag, History, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { TopicInsight, TopicPerformance } from "./topic-insight";

interface TopicListProps {
    sortedTopics: Topic[];
    subject: Subject;
    /** Acerto em questões de cada assunto (id do assunto → totais). */
    performance?: Record<string, TopicPerformance>;
    /** Evolução diária dos assuntos desta matéria. */
    topicDaily?: QuestionTopicDailyPoint[];
}

type StatusFilter = "ALL" | TopicStatus;

const FILTERS: { key: StatusFilter; label: string }[] = [
    { key: "ALL", label: "Todos" },
    { key: "PENDENTE", label: "Pendentes" },
    { key: "ESTUDANDO", label: "Estudando" },
    { key: "CONCLUIDO", label: "Concluídos" },
];

export function TopicList({ sortedTopics, subject, performance, topicDaily }: TopicListProps) {
    const router = useRouter();
    const folders = useCollapsedFolders(subject.id);
    const { topics, moveTopic, getTopicMeta, isReordering, activeTopic, dndProps, getDragProps } = useTopicReorder(subject.id, sortedTopics);

    const [query, setQuery] = useState("");
    const [status, setStatus] = useState<StatusFilter>("ALL");
    const [onlyPriority, setOnlyPriority] = useState(false);
    const [questionTopicId, setQuestionTopicId] = useState<string | null>(null);
    const [noteTopic, setNoteTopic] = useState<Topic | null>(null);
    const [isBusy, setIsBusy] = useState(false);

    const evolutions = useMemo(() => {
        const byTopic = new Map<string, QuestionTopicDailyPoint[]>();
        for (const point of topicDaily ?? []) byTopic.set(point.topicId, [...(byTopic.get(point.topicId) ?? []), point]);
        return new Map([...byTopic].map(([id, points]) => [id, analyzeTopic(points)]));
    }, [topicDaily]);

    const leafTopics = useMemo(() => topics.filter((topic) => !topic.isContainer), [topics]);
    // Último assunto estudado = o que recebeu questões registradas mais recentemente.
    const lastStudied = useMemo(() => {
        let best: { topic: Topic; at: string } | null = null;
        for (const topic of leafTopics) {
            const at = performance?.[topic.id]?.lastAnsweredAt;
            if (at && (!best || new Date(at) > new Date(best.at))) best = { topic, at };
        }
        return best;
    }, [leafTopics, performance]);

    const counts = useMemo(
        () => ({
            ALL: leafTopics.length,
            PENDENTE: leafTopics.filter((topic) => topic.status === "PENDENTE").length,
            ESTUDANDO: leafTopics.filter((topic) => topic.status === "ESTUDANDO").length,
            CONCLUIDO: leafTopics.filter((topic) => topic.status === "CONCLUIDO").length,
        }),
        [leafTopics],
    );

    const needle = normalizeText(query);
    const filtering = needle !== "" || status !== "ALL" || onlyPriority;
    const priorityCount = useMemo(() => leafTopics.filter((topic) => isPrioritized(topic.priority)).length, [leafTopics]);

    // Com filtro: mostra só os assuntos que batem; a pasta aparece quando algum subassunto dela bate.
    const visibleIds = useMemo(() => {
        if (!filtering) return null;
        const matches = (topic: Topic) => {
            if (status !== "ALL" && topic.status !== status) return false;
            if (onlyPriority && !isPrioritized(topic.priority)) return false;
            if (needle === "") return true;
            return normalizeText(topic.title).includes(needle) || (!!topic.parentTitle && normalizeText(topic.parentTitle).includes(needle));
        };
        const ids = new Set<string>();
        for (const topic of leafTopics) {
            if (!matches(topic)) continue;
            ids.add(topic.id);
            if (topic.parentId) ids.add(topic.parentId);
        }
        return ids;
    }, [filtering, leafTopics, needle, status, onlyPriority]);

    const matchCount = visibleIds ? leafTopics.filter((topic) => visibleIds.has(topic.id)).length : leafTopics.length;

    const questionGroups = useMemo(
        () => [{ id: subject.id, title: subject.title, color: subject.color, topics: leafTopics.map((topic) => ({ id: topic.id, title: topic.parentTitle ? `${topic.parentTitle} › ${topic.title}` : topic.title })) }],
        [leafTopics, subject.color, subject.id, subject.title],
    );

    const handleRegister = async (entries: QuestionEntryInput[]) => {
        if (isBusy) return;
        setIsBusy(true);
        toast.loading("Registrando questões...", { id: "question-log" });
        try {
            const result = await createQuestionLogsAction(entries);
            if (result.success) {
                toast.success(result.message, { id: "question-log" });
                setQuestionTopicId(null);
                router.refresh();
            } else {
                toastError(describeFailure("Não foi possível registrar as questões", result.message), { id: "question-log" });
            }
        } catch (error) {
            toastError(describeFailure("Erro ao registrar as questões", error), { id: "question-log", retry: () => void handleRegister(entries) });
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <>
            {leafTopics.length > 0 && (
                <div className="mb-3 flex flex-col gap-2 px-1 pt-1">
                    {lastStudied && (
                        <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                            <History aria-hidden className="size-4 shrink-0" />
                            <span className="min-w-0 truncate">
                                Último estudado: <span className="font-medium text-foreground">{lastStudied.topic.parentTitle ? `${lastStudied.topic.parentTitle} › ${lastStudied.topic.title}` : lastStudied.topic.title}</span>
                            </span>
                            <span className="shrink-0 text-xs">· {formatRelativeTime(lastStudied.at)}</span>
                        </p>
                    )}
                    <div className="relative">
                        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            type="search"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Buscar assunto"
                            aria-label="Buscar assunto"
                            className="pl-9"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status">
                        {FILTERS.map((filter) => (
                            <button
                                key={filter.key}
                                type="button"
                                aria-pressed={status === filter.key}
                                onClick={() => setStatus(filter.key)}
                                className={cn(
                                    "rounded-full px-3 py-1 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                                    status === filter.key ? "bg-primary text-primary-foreground" : "bg-foreground/6 hover:bg-foreground/12",
                                )}
                            >
                                {filter.label} <span className="tabular-nums opacity-70">{counts[filter.key]}</span>
                            </button>
                        ))}
                        {(priorityCount > 0 || onlyPriority) && (
                            <button
                                type="button"
                                aria-pressed={onlyPriority}
                                onClick={() => setOnlyPriority((value) => !value)}
                                className={cn(
                                    "flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                                    onlyPriority ? "bg-primary text-primary-foreground" : "bg-foreground/6 hover:bg-foreground/12",
                                )}
                            >
                                <Flag aria-hidden className="size-3.5" /> Prioritários <span className="tabular-nums opacity-70">{priorityCount}</span>
                            </button>
                        )}
                        {filtering && (
                            <button
                                type="button"
                                onClick={() => { setQuery(""); setStatus("ALL"); setOnlyPriority(false); }}
                                className="ml-auto flex items-center gap-1 rounded-full px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                            >
                                <X className="size-3.5" aria-hidden /> Limpar filtros
                            </button>
                        )}
                    </div>
                    {filtering && (
                        <p className="text-xs text-muted-foreground" aria-live="polite">
                            {matchCount === 0 ? "Nenhum assunto encontrado." : `${matchCount} de ${leafTopics.length} ${leafTopics.length === 1 ? "assunto" : "assuntos"}. A ordem só pode ser alterada sem filtros.`}
                        </p>
                    )}
                </div>
            )}

            <DndContext {...dndProps}>
                <div className="flex flex-col gap-2">
                    {topics.map((topic, index) => {
                        if (visibleIds ? !visibleIds.has(topic.id) : topic.parentId && folders.isCollapsed(topic.parentId)) return null;
                        const meta = getTopicMeta(topic.id);

                        return (
                            <TopicRow
                                key={topic.id || `topic-${index}`}
                                topic={topic}
                                index={index}
                                isFirst={meta.isFirst}
                                isLast={meta.isLast}
                                isSubtopic={meta.isSubtopic}
                                childCount={meta.childCount}
                                isCollapsed={filtering ? false : folders.isCollapsed(topic.id)}
                                onToggleCollapse={filtering ? undefined : () => folders.toggle(topic.id)}
                                subject={subject}
                                isReordering={isReordering}
                                dragProps={filtering ? undefined : getDragProps(topic.id)}
                                onMoveUp={() => moveTopic(topic.id, "up")}
                                onMoveDown={() => moveTopic(topic.id, "down")}
                                insight={performance ? <TopicInsight performance={performance[topic.id]} evolution={evolutions.get(topic.id)} /> : undefined}
                                onRegisterQuestions={() => setQuestionTopicId(topic.id)}
                                onCreateNote={() => setNoteTopic(topic)}
                            />
                        );
                    })}
                </div>
                <TopicDragOverlay topic={activeTopic} />
            </DndContext>

            <QuestionLogDialog
                open={questionTopicId !== null}
                onOpenChange={(open) => { if (!open) setQuestionTopicId(null); }}
                title="Registrar questões"
                description="Informe quantas questões você fez e quantas acertou neste assunto."
                groups={questionGroups}
                defaultTopicId={questionTopicId ?? undefined}
                required
                submitLabel="Registrar"
                isBusy={isBusy}
                onSubmit={handleRegister}
            />

            {noteTopic && (
                <CreateNoteDialog
                    key={noteTopic.id}
                    subjectId={subject.id}
                    open
                    onOpenChange={(open) => { if (!open) setNoteTopic(null); }}
                    initialTitle={noteTopic.title}
                    initialTags={[]}
                    hideTrigger
                />
            )}
        </>
    )
}
