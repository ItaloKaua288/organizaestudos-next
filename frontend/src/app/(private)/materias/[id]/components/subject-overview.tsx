import { getLevel, formatPercent } from "@/app/(private)/desempenho/components/performance-utils";
import { Card, CardContent } from "@/components/ui/card";
import { getDueReview } from "@/lib/review-due";
import { formatRelativeTime } from "@/lib/relative-time";
import { cn } from "@/lib/utils";
import type { QuestionSubjectStat } from "@/types/question";
import type { Timeline } from "@/types/timeline";
import type { Topic } from "@/types/topic";
import { CalendarClock, CircleHelp, History, RotateCcw } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const WEEKDAY_LABELS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Próxima sessão do cronograma (hoje, se ainda não terminou) no fuso de São Paulo. */
function nextSession(timelines: Timeline[] | undefined): { label: string; detail: string; today: boolean } | null {
    if (!timelines || timelines.length === 0) return null;

    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    const todayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
    const nowMinutes = Number(get("hour")) * 60 + Number(get("minute"));
    const toMinutes = (time: string) => {
        const [h, m] = (time ?? "").split(":").map(Number);
        return Number.isFinite(h) ? h * 60 + (m || 0) : 0;
    };

    let best: { diff: number; start: string; end: string; index: number } | null = null;
    for (const timeline of timelines) {
        const index = WEEKDAYS.findIndex((name) => normalize(timeline.day).startsWith(normalize(name)));
        if (index < 0) continue;
        let diff = (index - todayIndex + 7) % 7;
        if (diff === 0 && toMinutes(timeline.end_time) <= nowMinutes) diff = 7;
        const start = timeline.start_time ?? "";
        if (!best || diff < best.diff || (diff === best.diff && toMinutes(start) < toMinutes(best.start))) {
            best = { diff, start, end: timeline.end_time ?? "", index };
        }
    }
    if (!best) return null;

    const when = best.diff === 0 ? "Hoje" : best.diff === 1 ? "Amanhã" : WEEKDAY_LABELS[best.index].replace(/^./, (c) => c.toUpperCase());
    const hours = best.start ? `${best.start}${best.end ? ` às ${best.end}` : ""}` : "";
    return { label: when, detail: hours, today: best.diff === 0 };
}

function Tile({ icon, label, children, hint }: { icon: ReactNode; label: string; children: ReactNode; hint?: ReactNode }) {
    return (
        <div className="flex min-w-0 flex-col gap-1 rounded-xl bg-foreground/5 px-3.5 py-3">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {icon}
                {label}
            </span>
            <span className="truncate text-lg font-semibold leading-tight tabular-nums">{children}</span>
            {hint && <span className="truncate text-xs text-muted-foreground">{hint}</span>}
        </div>
    );
}

export function SubjectOverview({
    topics,
    timelines,
    stats,
    reviewsHref,
}: {
    /** Só os assuntos que contam (sem os organizadores). */
    topics: Topic[];
    timelines?: Timeline[];
    stats: QuestionSubjectStat | null;
    reviewsHref: string;
}) {
    const total = topics.length;
    const done = topics.filter((topic) => topic.status === "CONCLUIDO").length;
    const studying = topics.filter((topic) => topic.status === "ESTUDANDO").length;
    const pending = total - done - studying;
    const pct = (value: number) => (total === 0 ? 0 : Math.round((value / total) * 10000) / 100);
    const percentDone = total === 0 ? 0 : Math.round((done / total) * 100);

    const segments = [
        { key: "done", label: "Concluídos", count: done, bar: "bg-primary", dot: "bg-primary" },
        { key: "studying", label: "Em andamento", count: studying, bar: "bg-amber-500", dot: "bg-amber-500" },
        { key: "pending", label: "Não iniciados", count: pending, bar: "bg-foreground/15", dot: "bg-foreground/25" },
    ];

    const dueReviews = topics.map((topic) => getDueReview(topic)).filter((due) => due !== null);
    const overdue = dueReviews.filter((due) => due.overdueDays > 0).length;

    const answered = stats && stats.total > 0 ? stats : null;
    const level = answered ? getLevel(answered.percent) : null;
    const lastAnswered = stats?.topics.reduce<string | null>((latest, topic) => (topic.lastAnsweredAt && (!latest || topic.lastAnsweredAt > latest) ? topic.lastAnsweredAt : latest), null) ?? null;
    const next = nextSession(timelines);

    return (
        <Card size="sm">
            <CardContent className="flex flex-col gap-4">
                <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                    <div>
                        <p className="text-sm text-muted-foreground">Progresso de conclusão</p>
                        <p className="text-3xl font-semibold leading-tight tabular-nums">
                            {percentDone}%
                            <span className="ml-2 text-sm font-normal text-muted-foreground">
                                {total === 0 ? "nenhum assunto ainda" : `${done} de ${total} ${total === 1 ? "assunto concluído" : "assuntos concluídos"}`}
                            </span>
                        </p>
                    </div>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {segments.map((segment) => (
                            <li key={segment.key} className="flex items-center gap-1.5">
                                <span className={cn("size-2 rounded-full", segment.dot)} aria-hidden />
                                {segment.label} <span className="font-medium tabular-nums text-foreground">{segment.count}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <div
                    role="img"
                    aria-label={`${done} concluídos, ${studying} em andamento e ${pending} não iniciados, de ${total} assuntos`}
                    className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-foreground/8"
                >
                    {segments.map((segment) =>
                        segment.count > 0 ? (
                            <div key={segment.key} className={cn("h-full first:rounded-l-full last:rounded-r-full", segment.bar)} style={{ width: `${pct(segment.count)}%` }} title={`${segment.label}: ${segment.count}`} />
                        ) : null,
                    )}
                </div>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Tile
                        icon={<CircleHelp className="size-3.5" aria-hidden />}
                        label="Questões"
                        hint={answered ? `${answered.correct} acertos de ${answered.total}` : "Registre em Desempenho"}
                    >
                        {answered && level ? (
                            <>
                                <span className={level.text}>{formatPercent(answered.percent)}</span>
                                <span className="ml-1.5 text-sm font-normal text-muted-foreground">{answered.total} feitas</span>
                            </>
                        ) : (
                            <span className="text-muted-foreground">Sem questões</span>
                        )}
                    </Tile>

                    <Link href={reviewsHref} className="rounded-xl transition-colors hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none">
                        <Tile
                            icon={<RotateCcw className="size-3.5" aria-hidden />}
                            label="Revisões pendentes"
                            hint={dueReviews.length === 0 ? "Nada para revisar agora" : overdue > 0 ? `${overdue} ${overdue === 1 ? "atrasada" : "atrasadas"}` : "Vencem hoje"}
                        >
                            <span className={cn(overdue > 0 && "text-red-600 dark:text-red-400")}>{dueReviews.length}</span>
                        </Tile>
                    </Link>

                    <Tile icon={<History className="size-3.5" aria-hidden />} label="Última vez estudada" hint={lastAnswered ? "pela última questão registrada" : undefined}>
                        {lastAnswered ? formatRelativeTime(lastAnswered) : <span className="text-muted-foreground">Sem registro</span>}
                    </Tile>

                    <Tile icon={<CalendarClock className="size-3.5" aria-hidden />} label="Próxima sessão" hint={next?.detail}>
                        {next ? <span className={cn(next.today && "text-primary")}>{next.label}</span> : <span className="text-muted-foreground">Sem dias no cronograma</span>}
                    </Tile>
                </div>
            </CardContent>
        </Card>
    );
}
