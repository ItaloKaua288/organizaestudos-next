import { getProfilesAction } from "@/actions/profiles.actions";
import { getTopicsAction } from "@/actions/topics.actions";
import { ReviewSectionSkeleton } from "@/components/reviewSection";
import { PageHeader } from "@/components/page-header";
import { ReviewLimitControl } from "@/components/review-limit-control";
import { ReviewSpacingControl } from "@/components/review-spacing-control";
import { buttonVariants } from "@/components/ui/button";
import Link from "next/link";
import { Suspense } from "react";
import { RevisoesClient } from "./components/revisoes-client";
import { ReviewRules } from "./components/review-rules";
import type { Metadata } from "next";


export const metadata: Metadata = {
    title: "Revisões",
};

// Botão do limite diário de revisões (precisa do perfil ativo, por isso busca por conta própria).
async function ReviewLimitAction() {
    const { profiles, activeProfileId } = await getProfilesAction();
    const activeProfile = profiles.find(profile => profile.id === activeProfileId);

    if (!activeProfile) return null;

    return (
        <>
            <ReviewSpacingControl profileId={activeProfile.id} spacing={activeProfile.reviewSpacing ?? "padrao"} custom={activeProfile.reviewCustomIntervals ?? null} boost={activeProfile.reviewPriorityBoost !== false} />
            <ReviewLimitControl profileId={activeProfile.id} limit={activeProfile.reviewDailyLimit ?? null} />
        </>
    );
}

async function RevisaoContent() {
    const [allTopics, profilesState] = await Promise.all([getTopicsAction(), getProfilesAction()]);
    const topics = allTopics.filter(topic => topic.status === "CONCLUIDO");
    const activeProfile = profilesState.profiles.find(profile => profile.id === profilesState.activeProfileId);
    const reviewLimit = activeProfile?.reviewDailyLimit ?? null;

    if (topics.length === 0) {
        return (
            <div className="glass flex flex-col items-center gap-1 rounded-2xl px-6 py-12 text-center">
                <p className="font-medium">Nenhuma revisão por aqui ainda</p>
                <p className="max-w-sm text-sm text-muted-foreground">
                    Conclua um assunto em uma matéria e ele entra no ciclo de revisões. Se você já concluiu e nada aparece, recarregue a página.
                </p>
                <Link href="/materias" className={buttonVariants({ className: "mt-3" })}>
                    Ir para Matérias
                </Link>
            </div>
        );
    }

    return <RevisoesClient topics={topics} reviewLimit={reviewLimit} />;
}

export default function RevisaoPage() {
    return (
        <div>
            <PageHeader
                title="Revisões"
                actionsClassName="max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:[&>*]:w-full max-sm:[&>*]:justify-center max-sm:[&>*:last-child:nth-child(odd)]:col-span-2"
                actions={
                    <>
                        <ReviewRules />
                        <Suspense fallback={null}>
                            <ReviewLimitAction />
                        </Suspense>
                    </>
                }
                description="Assuntos concluídos voltam aqui em 1, 7 e 30 dias. Marque “Feito” e avalie como foi para ajustar a próxima data."
            />
            <Suspense
                fallback={
                    <div className="flex flex-col gap-4">
                        <ReviewSectionSkeleton />
                    </div>
                }
            >
                <RevisaoContent />
            </Suspense>
        </div>
    );
}
