"use client"

import { TopicDragOverlay, TopicRow } from "@/components/topic-row";
import { useCollapsedFolders } from "@/hooks/use-collapsed-folders";
import { useTopicReorder } from "@/hooks/use-topic-reorder";
import { analyzeTopic } from "@/app/(private)/desempenho/components/topic-trend";
import { QuestionTopicDailyPoint } from "@/types/question";
import { Subject } from "@/types/subject";
import { Topic } from "@/types/topic";
import { DndContext } from "@dnd-kit/core";
import { useMemo } from "react";
import { TopicInsight, TopicPerformance } from "./topic-insight";

interface TopicListProps {
    sortedTopics: Topic[];
    subject: Subject;
    /** Acerto em questões de cada assunto (id do assunto → totais). */
    performance?: Record<string, TopicPerformance>;
    /** Evolução diária dos assuntos desta matéria. */
    topicDaily?: QuestionTopicDailyPoint[];
}

export function TopicList({ sortedTopics, subject, performance, topicDaily }: TopicListProps) {
    const folders = useCollapsedFolders(subject.id);
    const { topics, moveTopic, getTopicMeta, isReordering, activeTopic, dndProps, getDragProps } = useTopicReorder(subject.id, sortedTopics);

    const evolutions = useMemo(() => {
        const byTopic = new Map<string, QuestionTopicDailyPoint[]>();
        for (const point of topicDaily ?? []) byTopic.set(point.topicId, [...(byTopic.get(point.topicId) ?? []), point]);
        return new Map([...byTopic].map(([id, points]) => [id, analyzeTopic(points)]));
    }, [topicDaily]);

    return (
        <DndContext {...dndProps}>
            <div className="flex flex-col gap-2">
                {topics.map((topic, index) => {
                    if (topic.parentId && folders.isCollapsed(topic.parentId)) return null;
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
                            isCollapsed={folders.isCollapsed(topic.id)}
                            onToggleCollapse={() => folders.toggle(topic.id)}
                            subject={subject}
                            isReordering={isReordering}
                            dragProps={getDragProps(topic.id)}
                            onMoveUp={() => moveTopic(topic.id, "up")}
                            onMoveDown={() => moveTopic(topic.id, "down")}
                            insight={performance ? <TopicInsight performance={performance[topic.id]} evolution={evolutions.get(topic.id)} /> : undefined}
                        />
                    );
                })}
            </div>
            <TopicDragOverlay topic={activeTopic} />
        </DndContext>
    )
}
