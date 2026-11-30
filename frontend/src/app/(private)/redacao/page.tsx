import { getEssaysAction } from "@/actions/essays.actions";
import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import { RedacaoClient } from "./components/redacao-client";

export const metadata: Metadata = {
    title: "Redação",
};

export default async function RedacaoPage() {
    const state = await getEssaysAction();

    return (
        <main>
            <PageHeader
                title="Redação"
                description="Registre suas redações dissertativo-argumentativas com a nota por critério e acompanhe como está indo."
            />

            <RedacaoClient state={state} />
        </main>
    );
}
