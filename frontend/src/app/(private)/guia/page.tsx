import { PageHeader } from "@/components/page-header";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FAQ, FEATURES, PAGES, START_STEPS } from "./guide-content";

export const metadata: Metadata = {
    title: "Guia",
};

const SECTIONS = [
    { id: "comecar", label: "Primeiros passos" },
    { id: "paginas", label: "Cada página" },
    { id: "recursos", label: "Recursos" },
    { id: "duvidas", label: "Dúvidas" },
];

const LINK_CLASS =
    "inline-flex items-center gap-1 rounded-md text-sm font-medium text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export default function GuiaPage() {
    return (
        <main className="flex flex-col gap-10 pb-8">
            <div>
                <PageHeader
                    title="Guia do Organiza Estudos"
                    description="Tudo o que o site faz e como usar, em poucos minutos. Comece pelos primeiros passos."
                    className="pb-4"
                />
                <nav aria-label="Seções do guia" className="flex flex-wrap gap-2">
                    {SECTIONS.map((section) => (
                        <a
                            key={section.id}
                            href={`#${section.id}`}
                            className="rounded-full bg-foreground/6 px-3 py-1 text-sm font-medium transition-colors hover:bg-foreground/12 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                        >
                            {section.label}
                        </a>
                    ))}
                </nav>
            </div>

            <section id="comecar" aria-labelledby="guia-comecar" className="scroll-mt-24">
                <h2 id="guia-comecar" className="mb-1 text-xl font-semibold">
                    Primeiros passos
                </h2>
                <p className="mb-4 text-sm text-muted-foreground">Seis passos para sair do zero e já ter o site trabalhando por você.</p>
                <ol className="flex flex-col gap-3">
                    {START_STEPS.map((step, index) => (
                        <li key={step.title} className="glass flex gap-4 rounded-2xl p-4 sm:p-5">
                            <span
                                aria-hidden
                                className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary tabular-nums"
                            >
                                {index + 1}
                            </span>
                            <div className="min-w-0 space-y-1">
                                <h3 className="font-medium">{step.title}</h3>
                                <p className="text-sm text-muted-foreground">{step.text}</p>
                                {step.href && (
                                    <Link href={step.href} className={LINK_CLASS}>
                                        {step.linkLabel} <ArrowRight aria-hidden className="size-3.5" />
                                    </Link>
                                )}
                            </div>
                        </li>
                    ))}
                </ol>
            </section>

            <section id="paginas" aria-labelledby="guia-paginas" className="scroll-mt-24">
                <h2 id="guia-paginas" className="mb-1 text-xl font-semibold">
                    Cada página
                </h2>
                <p className="mb-4 text-sm text-muted-foreground">Clique em “Como usar” para ver o que dá para fazer em cada uma.</p>
                <ul className="grid items-start gap-3 md:grid-cols-2">
                    {PAGES.map((page) => {
                        const Icon = page.icon;
                        return (
                            <li key={page.href} className="glass flex flex-col gap-3 rounded-2xl p-4 sm:p-5">
                                <div className="flex items-start gap-3">
                                    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-foreground/8 text-muted-foreground">
                                        <Icon className="size-4.5" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <h3 className="font-medium">{page.label}</h3>
                                        <p className="text-sm text-muted-foreground">{page.summary}</p>
                                    </div>
                                    <Link href={page.href} className={LINK_CLASS} aria-label={`Abrir ${page.label}`}>
                                        Abrir <ArrowRight aria-hidden className="size-3.5" />
                                    </Link>
                                </div>
                                <details className="group/details border-t border-border pt-3">
                                    <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md text-sm font-medium outline-none marker:hidden focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-details-marker]:hidden">
                                        Como usar
                                        <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-open/details:rotate-180 motion-reduce:transition-none" />
                                    </summary>
                                    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                                        {page.howTo.map((item) => (
                                            <li key={item}>{item}</li>
                                        ))}
                                    </ul>
                                </details>
                            </li>
                        );
                    })}
                </ul>
            </section>

            <section id="recursos" aria-labelledby="guia-recursos" className="scroll-mt-24">
                <h2 id="guia-recursos" className="mb-1 text-xl font-semibold">
                    Recursos que ajudam
                </h2>
                <p className="mb-4 text-sm text-muted-foreground">Funções que aparecem em várias telas e valem a pena conhecer.</p>
                <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                    {FEATURES.map((feature) => (
                        <div key={feature.title} className="border-l-2 border-primary/40 pl-4">
                            <dt className="font-medium">{feature.title}</dt>
                            <dd className="text-sm text-muted-foreground">{feature.text}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            <section id="duvidas" aria-labelledby="guia-duvidas" className="scroll-mt-24">
                <h2 id="guia-duvidas" className="mb-4 text-xl font-semibold">
                    Dúvidas comuns
                </h2>
                <div className="glass divide-y divide-border rounded-2xl px-4 sm:px-5">
                    {FAQ.map((item) => (
                        <details key={item.question} className="group/faq py-3">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-md font-medium outline-none marker:hidden focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-details-marker]:hidden">
                                {item.question}
                                <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open/faq:rotate-180 motion-reduce:transition-none" />
                            </summary>
                            <p className="mt-2 text-sm text-muted-foreground">{item.answer}</p>
                        </details>
                    ))}
                </div>
            </section>
        </main>
    );
}
