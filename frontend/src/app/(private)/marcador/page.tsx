import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import { MarcadorLoader } from "./components/marcador-loader";

export const metadata: Metadata = {
    title: "Marcador de questões",
};

export default function MarcadorPage() {
    return (
        <main>
            <PageHeader title="Marcador de questões" description="Cole uma prova, resolva marcando e rabiscando, e confira com o gabarito." />
            <MarcadorLoader />
        </main>
    );
}
