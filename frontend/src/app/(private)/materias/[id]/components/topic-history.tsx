import { TopicSheetTrigger } from "@/components/topic-sheet-trigger";
import { formatRelativeTime } from "@/lib/relative-time";
import type { QuestionTopicStat } from "@/types/question";
import type { Topic } from "@/types/topic";

const TIME_ZONE = "America/Sao_Paulo";
const dayKey = (value: Date) => value.toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

function dayLabel(key: string, todayKey: string, yesterdayKey: string, date: Date) {
    if (key === todayKey) return "Hoje";
    if (key === yesterdayKey) return "Ontem";
    return date.toLocaleDateString("pt-BR", { timeZone: TIME_ZONE, weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

type HistoryEntry = { topic: Topic; stat: QuestionTopicStat; at: Date };

/** Assuntos que já tiveram questões registradas, do mais recente ao mais antigo, agrupados por dia. */
export function TopicHistory({ topics, stats }: { topics: Topic[]; stats: QuestionTopicStat[] }) {
    const topicById = new Map(topics.map((topic) => [topic.id, topic]));
    const entries: HistoryEntry[] = stats
        .flatMap((stat) => {
            const topic = topicById.get(stat.id);
            const at = stat.lastAnsweredAt ? new Date(stat.lastAnsweredAt) : null;
            return topic && at && !isNaN(at.getTime()) ? [{ topic, stat, at }] : [];
        })
        .sort((a, b) => b.at.getTime() - a.at.getTime());

    if (entries.length === 0) {
        return (
            <div className="glass col-span-1 rounded-2xl px-6 py-12 text-center md:col-span-3">
                <p className="font-medium">Nenhum assunto estudado ainda</p>
                <p className="mt-1 text-sm text-muted-foreground">Os assuntos aparecem aqui, do mais recente ao mais antigo, assim que você registrar questões neles.</p>
            </div>
        );
    }

    const now = new Date();
    const todayKey = dayKey(now);
    const yesterdayKey = dayKey(new Date(now.getTime() - 24 * 60 * 60 * 1000));
    const groups: { key: string; label: string; items: HistoryEntry[] }[] = [];

    for (const entry of entries) {
        const key = dayKey(entry.at);
        const last = groups[groups.length - 1];
        if (last?.key === key) last.items.push(entry);
        else groups.push({ key, label: dayLabel(key, todayKey, yesterdayKey, entry.at), items: [entry] });
    }

    return (
        <div className="glass col-span-1 flex flex-col gap-4 rounded-2xl p-3 md:col-span-3">
            {groups.map((group) => (
                <section key={group.key} aria-label={group.label} className="flex flex-col gap-2">
                    <h2 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{group.label}</h2>
                    <ul className="flex flex-col gap-2">
                        {group.items.map(({ topic, stat, at }) => (
                            <li key={topic.id}>
                                <TopicSheetTrigger topic={topic} className="h-auto w-full justify-between gap-3 px-3 py-2.5 text-left whitespace-normal">
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium">{topic.parentTitle ? `${topic.parentTitle} › ${topic.title}` : topic.title}</span>
                                        <span className="block text-xs font-normal text-muted-foreground">
                                            {stat.correct} de {stat.total} {stat.total === 1 ? "questão" : "questões"} · {stat.sessions} {stat.sessions === 1 ? "sessão" : "sessões"}
                                        </span>
                                    </span>
                                    <span className="shrink-0 text-right">
                                        <span className="block font-semibold text-primary">{stat.percent}%</span>
                                        <span className="block text-xs font-normal text-muted-foreground">{formatRelativeTime(at)}</span>
                                    </span>
                                </TopicSheetTrigger>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    );
}
