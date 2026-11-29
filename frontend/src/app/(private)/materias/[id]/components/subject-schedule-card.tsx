import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buildSchedule, formatDuration } from "@/lib/subject-schedule";
import type { Timeline } from "@/types/timeline";
import { CalendarClock } from "lucide-react";

const formatDate = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

/** Cronograma da matéria: sessões da semana, próxima data e carga semanal. */
export function SubjectScheduleCard({ timelines }: { timelines?: Timeline[] }) {
    const { sessions, weeklyMinutes, next } = buildSchedule(timelines);

    return (
        <Card className="w-full" size="sm">
            <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                    Cronograma <CalendarClock className="size-4 text-muted-foreground" />
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
                {sessions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Sem dias vinculados. Adicione esta matéria ao cronograma para ver a próxima sessão aqui.</p>
                ) : (
                    <>
                        {next && (
                            <div className="rounded-xl bg-primary/10 px-3 py-2">
                                <p className="text-xs text-muted-foreground">Próxima sessão</p>
                                <p className="text-sm font-semibold">
                                    {next.inDays === 0 ? "Hoje" : next.inDays === 1 ? "Amanhã" : next.session.day}
                                    <span className="font-normal text-muted-foreground"> · {formatDate(next.date)}</span>
                                </p>
                                {next.session.start && (
                                    <p className="text-xs tabular-nums text-muted-foreground">
                                        {next.session.start}
                                        {next.session.end ? ` às ${next.session.end}` : ""}
                                        {next.session.minutes > 0 ? ` · ${formatDuration(next.session.minutes)}` : ""}
                                    </p>
                                )}
                            </div>
                        )}

                        <ul className="flex flex-col gap-1">
                            {sessions.map((session) => {
                                const isNext = next?.session.id === session.id;
                                return (
                                    <li key={session.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-sm odd:bg-foreground/4">
                                        <span className="flex items-center gap-2">
                                            {session.day}
                                            {isNext && <Badge variant="secondary">próxima</Badge>}
                                        </span>
                                        <span className="text-xs tabular-nums text-muted-foreground">
                                            {session.start}
                                            {session.end ? `–${session.end}` : ""}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>

                        <p className="text-xs text-muted-foreground">
                            <span className="font-medium tabular-nums text-foreground">{formatDuration(weeklyMinutes)}</span> por semana em {sessions.length} {sessions.length === 1 ? "sessão" : "sessões"}
                        </p>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
