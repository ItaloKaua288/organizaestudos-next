import { getNotes } from "@/actions/notes.actions";
import { getDetailSubjectAction } from "@/actions/subjects.actions";
import { SearchNotes } from "@/app/(private)/notas/[id]/components/search-notes";
import { CreateNoteDialog } from "@/components/Create-note-dialog";
import { NoteCard } from "@/components/note-card";
import { getQuestionStatsAction } from "@/actions/questions.actions";
import { ReviewSection } from "@/components/reviewSection";
import { SubjectActiveToggle } from "@/components/subject-active-toggle";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getTodayBR } from "@/lib/date";
import { cn } from "@/lib/utils";
import { TOPIC_TITLE_SEPARATOR, withoutContainers } from "@/lib/topic-tree";
import { Topic } from "@/types/topic";
import DOMPurify from "isomorphic-dompurify";
import { CheckCircle2, Clock, CornerDownLeft } from "lucide-react";
import Link from "next/link";
import { SubjectCardActions } from "../components/subject-card-actions";
import { CreateTopicForm } from "./components/create-topic-form";
import { getProfilesAction } from "@/actions/profiles.actions";
import { reviewDayNumber, todayDayNumberBR } from "@/lib/review-due";
import { isWaitingPrevious } from "@/lib/review-buckets";
import { SubjectCalendar, type CalendarReview } from "./components/subject-calendar";
import { SubjectOverview } from "./components/subject-overview";
import { SubjectScheduleCard } from "./components/subject-schedule-card";
import { TopicHistory } from "./components/topic-history";
import { TopicList } from "./components/topic-list";
import type { Metadata } from "next";


export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
    const { id } = await params;
    const subject = await getDetailSubjectAction(id).catch(() => null);

    return { title: subject?.title ?? "Matéria" };
}


export default async function DetailMateriaPage({
    params,
    searchParams
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ tab?: string; q?: string; tag?: string; nota?: string }>;
}) {
    const { id } = await params;

    const resolvedSearchParams = await searchParams;
    const tab = resolvedSearchParams.tab || "assuntos";
    const { q, tag, nota } = resolvedSearchParams;

    const subject = await getDetailSubjectAction(id);

    if (!subject) {
        return (
            <main className="introduction-Page flex flex-col items-start gap-4">
                <PageHeader title="Matéria não encontrada" description="Ela pode ter sido removida ou o link está incorreto." />
                <Link href="/materias" className={buttonVariants({ variant: "outline" })}>
                    <CornerDownLeft /> Voltar para matérias
                </Link>
            </main>
        );
    }

    if (subject.active === false) {
        return (
            <main className="introduction-Page flex flex-col gap-4">
                <PageHeader title="Detalhes da matéria" />
                <Card className="border-dashed">
                    <CardHeader className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3 opacity-70">
                            <span
                                className="size-4 shrink-0 rounded-full"
                                style={{ backgroundColor: subject.color || "#ccc" }}
                                aria-hidden="true"
                            />
                            <CardTitle className="truncate text-2xl">{subject.title}</CardTitle>
                            <Badge variant="secondary">Desativada</Badge>
                        </div>
                        <SubjectActiveToggle subjectId={subject.id} active={false} />
                    </CardHeader>
                    <CardContent>
                        <p className="max-w-prose text-sm text-muted-foreground">
                            Esta matéria está desativada: assuntos, notas, revisões e cronograma ficam ocultos e não podem ser alterados. Nada foi apagado, ao reativar tudo volta como estava.
                        </p>
                    </CardContent>
                </Card>
                <Link href="/materias" className={buttonVariants({ variant: "outline", className: "self-start" })}>
                    <CornerDownLeft /> Voltar para matérias
                </Link>
            </main>
        );
    }

    // Assuntos com subassuntos são só organizadores: não contam no progresso nem nas revisões.
    const countableTopics = withoutContainers(subject.topics ?? []);
    const totalTopics = countableTopics.length;
    // Desempenho em questões desta matéria (se a API falhar, o resumo e a lista só mostram "Sem questões").
    const allQuestionStats = await getQuestionStatsAction().catch(() => null);
    const questionStats = allQuestionStats?.subjects.find((item) => item.id === subject.id) ?? null;
    const topicPerformance = Object.fromEntries((questionStats?.topics ?? []).map((topic) => [topic.id, { total: topic.total, correct: topic.correct, percent: topic.percent, lastAnsweredAt: topic.lastAnsweredAt }]));
    const subjectTopicIds = new Set((subject.topics ?? []).map((topic) => topic.id));
    const topicDaily = (allQuestionStats?.topicDaily ?? []).filter((point) => subjectTopicIds.has(point.topicId));
    const profilesState = await getProfilesAction().catch(() => null);
    const examDate = profilesState?.profiles.find((profile) => profile.id === profilesState.activeProfileId)?.examDate?.slice(0, 10) ?? null;
    const studyDates = [...new Set((allQuestionStats?.subjectDaily ?? []).filter((point) => point.subjectId === subject.id).map((point) => point.date))];
    const todayDay = todayDayNumberBR();
    // Revisão pendente de cada assunto concluído: a primeira ainda não feita.
    const calendarReviews: CalendarReview[] = countableTopics.flatMap((topic) => {
        if (topic.status !== "CONCLUIDO" || !topic.reviews) return [];
        const current = [topic.reviews.first, topic.reviews.second, topic.reviews.third].find((review) => review && !review.concluded && review.date);
        const day = current ? reviewDayNumber(current.date) : null;
        return current && day !== null ? [{ date: new Date(current.date).toISOString().slice(0, 10), overdue: day < todayDay }] : [];
    });
    const countableIds = new Set(countableTopics.map((topic) => topic.id));
    const studiedCount = (questionStats?.topics ?? []).filter((stat) => stat.lastAnsweredAt && countableIds.has(stat.id)).length;
    const sortedTopics = subject.topics ? [...subject.topics].sort((a, b) => a.order - b.order) : [];

    const allReviews: { topicTitle: string; reviewType: string; date: string; concluded: boolean; status: boolean }[] = [];
    countableTopics.forEach(topic => {
        if (topic.reviews) {
            allReviews.push({ topicTitle: topic.title, reviewType: 'R1', date: topic.reviews.first.date, concluded: topic.reviews.first.concluded, status: topic.status === "CONCLUIDO" });
            allReviews.push({ topicTitle: topic.title, reviewType: 'R2', date: topic.reviews.second.date, concluded: topic.reviews.second.concluded, status: topic.status === "CONCLUIDO" });
            allReviews.push({ topicTitle: topic.title, reviewType: 'R3', date: topic.reviews.third.date, concluded: topic.reviews.third.concluded, status: topic.status === "CONCLUIDO" });
        }
    });

    const tabBase = "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
    const activeTabStyle = `${tabBase} bg-(--glass-fill-strong) text-foreground shadow-[inset_0_1px_0_var(--glass-edge),0_0_0_1px_var(--glass-ring)]`;
    const inactiveTabStyle = `${tabBase} text-muted-foreground hover:bg-foreground/6 hover:text-foreground`;

    // Aba de notas: mesma listagem, busca e filtro por tag da página de anotações da matéria.
    const allNotas = tab === 'notas' ? await getNotes(id) : [];

    const tagCounts = new Map<string, number>();
    for (const note of allNotas) {
        for (const noteTag of note.tags ?? []) {
            tagCounts.set(noteTag, (tagCounts.get(noteTag) ?? 0) + 1);
        }
    }
    const allTags = [...tagCounts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
        .map(([name, count]) => ({ name, count }));

    const query = q?.toLowerCase() || "";
    const activeTag = tag && tagCounts.has(tag) ? tag : undefined;

    const filteredNotas = allNotas.filter((note) => {
        // Vindo de um link entre notas (?nota=), a nota de destino sempre aparece.
        if (nota && note.id === nota) return true;

        if (activeTag && !(note.tags ?? []).includes(activeTag)) return false;

        if (!query) return true;

        return (
            note.title.toLowerCase().includes(query) ||
            note.content.toLowerCase().includes(query) ||
            (note.tags ?? []).some((noteTag) => noteTag.includes(query.replace(/^#/, "")))
        );
    }).sort((a, b) => (b.is_pined ? 1 : 0) - (a.is_pined ? 1 : 0));

    // Mantém a busca ao trocar de tag.
    const tagHref = (name?: string) => {
        const params = new URLSearchParams({ tab: "notas" });
        if (q) params.set("q", q);
        if (name) params.set("tag", name);
        return `/materias/${id}?${params.toString()}`;
    };

    const tagPillBase = "rounded-full px-3 py-1 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";

    const now = getTodayBR();

    const sortReviews = (topicsList: Topic[], reviewKey: "first" | "second" | "third") => {
        return [...topicsList].sort((a, b) => {
            const aDate = new Date(a.reviews[reviewKey].date);
            const bDate = new Date(b.reviews[reviewKey].date);

            const aLate = aDate < now;
            const bLate = bDate < now;

            if (aLate !== bLate) {
                return aLate ? -1 : 1;
            }
            return aDate.getTime() - bDate.getTime();
        });
    };

    // Na aba de revisões o subassunto aparece como "Assunto › Subassunto".
    const concludedTopics = withoutContainers(sortedTopics)
        .filter(topic => topic.status === "CONCLUIDO")
        .map(topic => topic.parentTitle ? { ...topic, title: `${topic.parentTitle}${TOPIC_TITLE_SEPARATOR}${topic.title}` } : topic)
    const topicTimes = {
        concluded: concludedTopics.filter(
            topic =>
                topic.reviews.first.concluded ||
                topic.reviews.second.concluded ||
                topic.reviews.third.concluded
        ),
        day: sortReviews(
            concludedTopics.filter(topic => !topic.reviews.first.concluded),
            "first"
        ),
        week: sortReviews(
            concludedTopics.filter(topic => !topic.reviews.second.concluded && !isWaitingPrevious(topic, 2)),
            "second"
        ),
        month: sortReviews(
            concludedTopics.filter(topic => !topic.reviews.third.concluded && !isWaitingPrevious(topic, 3)),
            "third"
        ),
    };

    const sections = [
        { title: "1° Revisão", reviewIndex: 1, icon: <Clock size={20} />, topics: topicTimes.day },
        { title: "2° Revisão", reviewIndex: 2, icon: <Clock size={20} />, topics: topicTimes.week },
        { title: "3° Revisão", reviewIndex: 3, icon: <Clock size={20} />, topics: topicTimes.month },
        { title: "Concluído", icon: <CheckCircle2 size={20} className="text-primary" />, topics: topicTimes.concluded },
    ];

    return (
        <main className="introduction-Page flex flex-col">
            <PageHeader
                title={
                    <span className="flex items-center gap-3">
                        <span
                            className="size-4 shrink-0 rounded-full"
                            style={{ backgroundColor: subject.color || "#ccc" }}
                            aria-hidden="true"
                        />
                        <span className="min-w-0 truncate">{subject.title}</span>
                    </span>
                }
                description="Assuntos, notas e revisões desta matéria."
                actions={
                    <>
                        <SubjectCardActions subject={subject} redirectAfterDelete="/materias" showLabels />
                        <Link href="/materias" className={buttonVariants({ variant: "outline", size: "sm" })}>
                            <CornerDownLeft /> Matérias
                        </Link>
                    </>
                }
            />
            <section className="flex flex-col gap-6">
                <SubjectOverview topics={countableTopics} timelines={subject.timelines} stats={questionStats} reviewsHref="?tab=revisoes" />

                <nav aria-label="Seções da matéria" className="glass flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl p-1">
                    <Link href="?tab=assuntos" aria-current={tab === 'assuntos' ? "page" : undefined} className={tab === 'assuntos' ? activeTabStyle : inactiveTabStyle}>
                        Assuntos <Badge variant="secondary">{totalTopics}</Badge>
                    </Link>
                    <Link href="?tab=notas" aria-current={tab === 'notas' ? "page" : undefined} className={tab === 'notas' ? activeTabStyle : inactiveTabStyle}>
                        Notas <Badge variant="secondary">{subject.notes?.length ?? 0}</Badge>
                    </Link>
                    <Link href="?tab=revisoes" aria-current={tab === 'revisoes' ? "page" : undefined} className={tab === 'revisoes' ? activeTabStyle : inactiveTabStyle}>
                        Revisões <Badge variant="secondary">{allReviews.filter(r => !r.concluded && r.status).length}</Badge>
                    </Link>
                    <Link href="?tab=historico" aria-current={tab === 'historico' ? "page" : undefined} className={tab === 'historico' ? activeTabStyle : inactiveTabStyle}>
                        Estudados <Badge variant="secondary">{studiedCount}</Badge>
                    </Link>
                </nav>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    {tab === 'assuntos' && (
                        <div className="glass col-span-1 rounded-2xl p-3 md:col-span-3">
                            <TopicList sortedTopics={sortedTopics} subject={subject} performance={allQuestionStats ? topicPerformance : undefined} topicDaily={topicDaily} />
                            <CreateTopicForm subjectId={subject.id} />
                        </div>
                    )}

                    {tab === 'historico' && <TopicHistory topics={countableTopics} stats={questionStats?.topics ?? []} />}

                    {tab === 'notas' && (
                        <div className="animate-in fade-in duration-300 col-span-1 flex flex-col gap-4 md:col-span-3">
                            <div className="flex flex-wrap items-center justify-end gap-2">
                                <SearchNotes />
                                <CreateNoteDialog subjectId={id} tagSuggestions={allTags.map((item) => item.name)} />
                            </div>

                            {allTags.length > 0 ? (
                                <nav aria-label="Filtrar por tag" className="flex flex-wrap items-center gap-2">
                                    <Link
                                        href={tagHref()}
                                        scroll={false}
                                        aria-current={!activeTag ? "true" : undefined}
                                        className={cn(tagPillBase, !activeTag ? "bg-primary text-primary-foreground" : "bg-foreground/6 hover:bg-foreground/12")}
                                    >
                                        Todas <span className="opacity-70">{allNotas.length}</span>
                                    </Link>
                                    {allTags.map((item) => (
                                        <Link
                                            key={item.name}
                                            href={tagHref(item.name)}
                                            scroll={false}
                                            aria-current={activeTag === item.name ? "true" : undefined}
                                            className={cn(tagPillBase, activeTag === item.name ? "bg-primary text-primary-foreground" : "bg-foreground/6 hover:bg-foreground/12")}
                                        >
                                            #{item.name} <span className="opacity-70">{item.count}</span>
                                        </Link>
                                    ))}
                                </nav>
                            ) : null}

                            <section aria-label="Listagem de anotações">
                                {allNotas.length === 0 ? (
                                    <div className="glass rounded-2xl px-6 py-12 text-center">
                                        <p className="font-medium">Nenhuma nota nesta matéria</p>
                                        <p className="mt-1 text-sm text-muted-foreground">Use Nova nota para criar a primeira.</p>
                                    </div>
                                ) : filteredNotas.length === 0 ? (
                                    <div className="glass rounded-2xl px-6 py-12 text-center">
                                        <p className="font-medium">
                                            {activeTag && !q ? `Nenhuma nota com a tag #${activeTag}` : `Nada encontrado para “${q ?? ""}”`}
                                        </p>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            {activeTag ? "Escolha outra tag ou limpe o filtro." : "Tente outro termo de busca."}
                                        </p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        {filteredNotas.map((note) => (
                                            <NoteCard
                                                key={note.id}
                                                note={note}
                                                subjectId={id}
                                                html={DOMPurify.sanitize(note.content)}
                                                tagSuggestions={allTags.map((item) => item.name)}
                                                basePath={`/materias/${id}`}
                                            />
                                        ))}
                                    </div>
                                )}
                            </section>
                        </div>
                    )}

                    {tab === 'revisoes' && (
                        <div className="animate-in fade-in duration-300 w-full flex flex-col gap-3 col-span-1 md:col-span-3">
                            {sections.map((sec, index) => (
                                <ReviewSection
                                    key={index}
                                    title={sec.title}
                                    reviewIndex={sec.reviewIndex!}
                                    icon={sec.icon}
                                    topics={sec.topics}
                                />
                            ))}
                        </div>
                    )
                    }

                    <div className="flex flex-col gap-4 col-span-1 md:pr-2">
                        <SubjectScheduleCard timelines={subject.timelines} />
                        <Card className="w-full" size="sm">
                            <CardHeader>
                                <CardTitle>Calendário</CardTitle>
                            </CardHeader>
                            <CardContent className="flex justify-center">
                                <SubjectCalendar studyDates={studyDates} reviews={calendarReviews} examDate={examDate} />
                            </CardContent>
                        </Card>
                    </div>
                </div >
            </section >
        </main >
    );
}
