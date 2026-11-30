"use client";

import { ReviewSection } from "@/components/reviewSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getReviewDueDays, type ReviewIndex } from "@/lib/review-buckets";
import { buildReviewLoad } from "@/lib/review-limit";
import { cn } from "@/lib/utils";
import type { Topic } from "@/types/topic";
import { CheckCircle2, Clock, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { ReviewOverview } from "./review-overview";

type Filter = "all" | "overdue" | "today" | "week";

const FILTERS: { key: Filter; label: string }[] = [
    { key: "all", label: "Todas" },
    { key: "overdue", label: "Atrasadas" },
    { key: "today", label: "Hoje" },
    { key: "week", label: "Próximos 7 dias" },
];

const matchesFilter = (filter: Filter, days: number) =>
    filter === "all" ? true : filter === "overdue" ? days < 0 : filter === "today" ? days === 0 : days >= 1 && days <= 7;

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

type RevisoesClientProps = {
    /** Assuntos concluídos (os que entram no ciclo de revisões). */
    topics: Topic[];
    reviewLimit: number | null;
};

export function RevisoesClient({ topics, reviewLimit }: RevisoesClientProps) {
    const [filter, setFilter] = useState<Filter>("all");
    const [query, setQuery] = useState("");

    const reviewLoad = useMemo(() => buildReviewLoad(topics), [topics]);

    const sections = useMemo(() => {
        // Atrasadas primeiro, depois por data (a conta é a mesma de antes, só que aqui no cliente).
        const now = new Date();
        const sortReviews = (list: Topic[], key: "first" | "second" | "third") =>
            [...list].sort((a, b) => {
                const aDate = new Date(a.reviews[key].date);
                const bDate = new Date(b.reviews[key].date);
                const aLate = aDate < now;
                const bLate = bDate < now;
                if (aLate !== bLate) return aLate ? -1 : 1;
                return aDate.getTime() - bDate.getTime();
            });

        const needle = normalize(query);
        const searched = needle ? topics.filter((topic) => normalize(`${topic.title} ${topic.subject.title}`).includes(needle)) : topics;

        const pick = (index: ReviewIndex, key: "first" | "second" | "third") =>
            sortReviews(
                searched.filter((topic) => !topic.reviews[key].concluded && matchesFilter(filter, getReviewDueDays(topic, index))),
                key
            );

        return {
            first: pick(1, "first"),
            second: pick(2, "second"),
            third: pick(3, "third"),
            concluded: searched.filter((topic) => topic.reviews.first.concluded || topic.reviews.second.concluded || topic.reviews.third.concluded),
        };
    }, [topics, filter, query]);

    // Quantas revisões cada filtro mostra (somando as 3 listas), para o número aparecer no botão.
    const counts = useMemo(() => {
        const result: Record<Filter, number> = { all: 0, overdue: 0, today: 0, week: 0 };
        for (const topic of topics) {
            (["first", "second", "third"] as const).forEach((key, i) => {
                if (topic.reviews[key].concluded) return;
                const days = getReviewDueDays(topic, (i + 1) as ReviewIndex);
                result.all++;
                if (days < 0) result.overdue++;
                else if (days === 0) result.today++;
                else if (days <= 7) result.week++;
            });
        }
        return result;
    }, [topics]);

    const filtering = filter !== "all" || normalize(query) !== "";
    const visibleCount = sections.first.length + sections.second.length + sections.third.length;

    return (
        <div className="flex flex-col gap-4">
            <ReviewOverview load={reviewLoad} limit={reviewLimit} topics={topics} />

            {/* Filtros */}
            <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Filtrar revisões" className="flex flex-wrap gap-1 rounded-xl border border-border bg-foreground/4 p-1 text-sm">
                    {FILTERS.map((option) => (
                        <button
                            key={option.key}
                            type="button"
                            aria-pressed={filter === option.key}
                            onClick={() => setFilter(option.key)}
                            className={cn(
                                "cursor-pointer rounded-lg px-3 py-1.5 transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none motion-reduce:transition-none",
                                filter === option.key ? "bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {option.label} <span className="tabular-nums opacity-70">({counts[option.key]})</span>
                        </button>
                    ))}
                </div>

                <div className="relative min-w-48 flex-1 sm:max-w-xs">
                    <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Buscar assunto ou matéria"
                        aria-label="Buscar assunto ou matéria"
                        className="pl-9"
                    />
                </div>

                {filtering && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => { setFilter("all"); setQuery(""); }}>
                        <X className="h-4 w-4" /> Limpar
                    </Button>
                )}
            </div>

            {filtering && visibleCount === 0 && (
                <p className="glass rounded-2xl px-6 py-10 text-center text-sm text-muted-foreground">Nenhuma revisão encontrada com esses filtros.</p>
            )}

            {/* A chave faz as seções voltarem ao tamanho inicial quando o filtro muda. */}
            {(!filtering || sections.first.length > 0) && (
                <ReviewSection key={`1-${filter}-${query}`} title="1° Revisão" reviewIndex={1} icon={<Clock size={20} />} topics={sections.first} reviewLimit={reviewLimit} reviewLoad={reviewLoad} groupByDue pageSize={8} />
            )}
            {(!filtering || sections.second.length > 0) && (
                <ReviewSection key={`2-${filter}-${query}`} title="2° Revisão" reviewIndex={2} icon={<Clock size={20} />} topics={sections.second} reviewLimit={reviewLimit} reviewLoad={reviewLoad} groupByDue pageSize={8} />
            )}
            {(!filtering || sections.third.length > 0) && (
                <ReviewSection key={`3-${filter}-${query}`} title="3° Revisão" reviewIndex={3} icon={<Clock size={20} />} topics={sections.third} reviewLimit={reviewLimit} reviewLoad={reviewLoad} groupByDue pageSize={8} />
            )}
            {filter === "all" && (
                <ReviewSection
                    key={`done-${query}`}
                    title="Concluído"
                    icon={<CheckCircle2 size={20} className="text-primary" />}
                    topics={sections.concluded}
                    reviewLimit={reviewLimit}
                    reviewLoad={reviewLoad}
                    collapsible
                    defaultCollapsed
                    pageSize={10}
                />
            )}
        </div>
    );
}
