"use server";

import { getProfilesAction } from "@/actions/profiles.actions";
import { getQuestionStatsAction } from "@/actions/questions.actions";
import { getDetailSubjectAction } from "@/actions/subjects.actions";

/** Tudo o que o resumo da matéria mostra (mesmas fontes da página de detalhes). */
export async function getSubjectSummaryAction(subjectId: string) {
    // Sem cache: o resumo é recarregado logo depois de mudanças feitas dentro dele.
    const [subject, stats, profiles] = await Promise.all([
        getDetailSubjectAction(subjectId, { fresh: true }),
        getQuestionStatsAction().catch(() => null),
        getProfilesAction().catch(() => null),
    ]);

    const topicIds = new Set(subject.topics.map((topic) => topic.id));
    return {
        subject,
        stats: stats?.subjects.find((item) => item.id === subjectId) ?? null,
        topicDaily: (stats?.topicDaily ?? []).filter((point) => topicIds.has(point.topicId)),
        examDate: profiles?.profiles.find((profile) => profile.id === profiles.activeProfileId)?.examDate?.slice(0, 10) ?? null,
    };
}

export type SubjectSummary = Awaited<ReturnType<typeof getSubjectSummaryAction>>;
