import type { Timeline } from "@/types/timeline";

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const toMinutes = (time: string | undefined) => {
    const [h, m] = (time ?? "").split(":").map(Number);
    return Number.isFinite(h) ? h * 60 + (m || 0) : 0;
};

export const weekdayIndex = (day: string) => WEEKDAYS.findIndex((name) => normalize(day).startsWith(normalize(name)));

export type ScheduleSession = {
    id: string;
    day: string;
    dayIndex: number;
    start: string;
    end: string;
    minutes: number;
};

export type NextSession = {
    session: ScheduleSession;
    /** 0 = hoje, 1 = amanhã... */
    inDays: number;
    /** Data da sessão (AAAA-MM-DD). */
    date: string;
};

export type SubjectSchedule = {
    sessions: ScheduleSession[];
    weeklyMinutes: number;
    next: NextSession | null;
};

export const formatDuration = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m} min`;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
};

/** Sessões da semana ordenadas (domingo a sábado), carga semanal e próxima sessão (hoje só se ainda não terminou), no fuso de São Paulo. */
export function buildSchedule(timelines: Timeline[] | undefined, now: Date = new Date()): SubjectSchedule {
    const sessions: ScheduleSession[] = (timelines ?? [])
        .map((timeline, index) => ({
            id: timeline.id || `${timeline.day}-${index}`,
            day: timeline.day,
            dayIndex: weekdayIndex(timeline.day),
            start: timeline.start_time ?? "",
            end: timeline.end_time ?? "",
            minutes: Math.max(0, toMinutes(timeline.end_time) - toMinutes(timeline.start_time)),
        }))
        .filter((session) => session.dayIndex >= 0)
        .sort((a, b) => a.dayIndex - b.dayIndex || toMinutes(a.start) - toMinutes(b.start));

    const weeklyMinutes = sessions.reduce((sum, session) => sum + session.minutes, 0);
    if (sessions.length === 0) return { sessions, weeklyMinutes, next: null };

    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    const todayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
    const nowMinutes = Number(get("hour")) * 60 + Number(get("minute"));

    let best: { session: ScheduleSession; diff: number } | null = null;
    for (const session of sessions) {
        let diff = (session.dayIndex - todayIndex + 7) % 7;
        if (diff === 0 && toMinutes(session.end) <= nowMinutes) diff = 7;
        if (!best || diff < best.diff || (diff === best.diff && toMinutes(session.start) < toMinutes(best.session.start))) best = { session, diff };
    }

    const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now).split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day + best!.diff)).toISOString().slice(0, 10);
    return { sessions, weeklyMinutes, next: { session: best!.session, inDays: best!.diff, date } };
}
