import { getEssaysAction } from "@/actions/essays.actions";
import { getSkeletonsAction } from "@/actions/essaySkeleton.actions";
import { getRepertoiresAction } from "@/actions/repertoire.actions";
import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import { RedacaoClient } from "./components/redacao-client";

export const metadata: Metadata = {
    title: "Redação",
};

export default async function RedacaoPage() {
    const [state, repertoires, skeletons] = await Promise.all([
        getEssaysAction(),
        // O repertório é um extra: se falhar, o resto da página segue funcionando.
        getRepertoiresAction().catch(() => []),
        getSkeletonsAction().catch(() => []),
    ]);

    return (
        <main>
            <PageHeader
                title="Redação"
                description="Registre suas redações, acompanhe a nota por critério e prepare o texto com repertório e esqueletos."
            />

            <RedacaoClient state={state} repertoires={repertoires} skeletons={skeletons} />
        </main>
    );
}
