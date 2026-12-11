import { getDifficultyAction } from "@/actions/difficulty.actions";
import { getProfilesAction } from "@/actions/profiles.actions";
import { getQuestionStatsAction } from "@/actions/questions.actions";
import { PageHeader } from "@/components/page-header";
import { DesempenhoClient } from "./components/desempenho-client";
import type { Metadata } from "next";


export const metadata: Metadata = {
    title: "Desempenho",
};

const TABS = ["resumo", "materias", "prova", "dificuldade", "erradas"] as const;
type Tab = (typeof TABS)[number];

export default async function DesempenhoPage({ searchParams }: { searchParams: Promise<{ tab?: string; topic?: string }> }) {
    const { tab, topic } = await searchParams;
    const initialTab = TABS.find((item) => item === tab) as Tab | undefined;

    const [stats, difficulty, profilesState] = await Promise.all([
        getQuestionStatsAction(),
        getDifficultyAction(),
        // Sem a data da prova a projeção some, mas o resto da página segue funcionando.
        getProfilesAction().catch(() => null),
    ]);
    const activeProfile = profilesState?.profiles.find((profile) => profile.id === profilesState.activeProfileId) ?? null;

    return (
        <main>
            <PageHeader
                title="Desempenho"
                description="Seu % de acerto por matéria e por assunto. Os pontos mais fracos aparecem primeiro."
            />

            <DesempenhoClient
                // Muda a chave quando o link traz outra aba/assunto, para a página abrir já no lugar certo.
                key={`${initialTab ?? ""}-${topic ?? ""}`}
                stats={stats}
                examDate={activeProfile?.examDate ?? null}
                initialTab={initialTab}
                initialTopicId={topic}
                difficulty={difficulty}
                profileId={activeProfile?.id ?? null}
            />
        </main>
    );
}
