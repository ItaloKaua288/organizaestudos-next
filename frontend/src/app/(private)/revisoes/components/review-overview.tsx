"use client";

import { cn } from "@/lib/utils";
import type { Topic } from "@/types/topic";
import { useState } from "react";
import type { ReviewLoad } from "@/lib/review-limit";
import { AlertTriangle, CalendarClock, CalendarDays, Sun } from "lucide-react";

const DAY_MS = 86_400_000;
const FORECAST_DAYS = 14;
const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Hoje (AAAA-MM-DD) no horário de Brasília. */
const todayKey = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const addDays = (key: string, days: number) => new Date(new Date(`${key}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
const round = (value: number) => Math.round(value * 100) / 100;

type ReviewOverviewProps = {
    /** Revisões pendentes por dia. */
    load: ReviewLoad;
    /** Limite diário do perfil (null = sem limite). */
    limit: number | null;
    /** Assuntos com revisões: usados para listar, ao passar o mouse na barra, quais revisões caem naquele dia. */
    topics?: Topic[];
};

type DayItem = { id: string; title: string; subject: string; color: string; step: 1 | 2 | 3; key: string };
type Hover = { id: string; label: string; items: DayItem[]; left: number };

const SLOTS = ["first", "second", "third"] as const;
const MAX_LISTED = 8;
const TOOLTIP_WIDTH = 288;

/** Revisões pendentes agrupadas pelo dia em que vencem (AAAA-MM-DD). */
function groupByDay(topics: Topic[]) {
    const groups: Record<string, DayItem[]> = {};
    for (const topic of topics) {
        SLOTS.forEach((slot, index) => {
            const review = topic.reviews?.[slot];
            if (!review?.date || review.concluded) return;
            const key = new Date(review.date).toISOString().slice(0, 10);
            (groups[key] ??= []).push({ id: `${topic.id}-${slot}`, title: topic.title, subject: topic.subject.title, color: topic.subject.color, step: (index + 1) as 1 | 2 | 3, key });
        });
    }
    for (const list of Object.values(groups)) list.sort((a, b) => a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title));
    return groups;
}

const shortDate = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

function StatCard({
    icon: Icon,
    label,
    value,
    hint,
    tone = "default",
}: {
    icon: typeof Sun;
    label: string;
    value: number;
    hint?: string;
    tone?: "default" | "danger" | "accent" | "warning";
}) {
    return (
        <div
            className={cn(
                "rounded-xl border bg-card px-4 py-3",
                tone === "danger" && value > 0 ? "border-red-500/40 bg-red-500/8" : "border-border",
                tone === "accent" && value > 0 && "border-primary/40 bg-primary/8",
                tone === "warning" && "border-amber-500/40 bg-amber-500/8"
            )}
        >
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Icon className="h-3.5 w-3.5" /> {label}
            </dt>
            <dd className="font-heading text-2xl font-semibold tabular-nums">{value}</dd>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

/** Resumo do que está pendente e a previsão de revisões dos próximos dias, comparada ao limite diário. */
export function ReviewOverview({ load, limit, topics }: ReviewOverviewProps) {
    const today = todayKey();
    const [hover, setHover] = useState<Hover | null>(null);
    const groups = topics ? groupByDay(topics) : null;

    // Mostra a lista de revisões do dia sobre a barra apontada (também ao focar com o teclado ou tocar).
    const show = (element: HTMLElement, id: string, label: string, items: DayItem[]) => {
        const wrapper = element.closest<HTMLElement>("[data-tooltip-area]");
        if (!wrapper || items.length === 0) return setHover(null);
        const box = element.getBoundingClientRect();
        const area = wrapper.getBoundingClientRect();
        const center = box.left - area.left + box.width / 2;
        const left = Math.min(Math.max(center - TOOLTIP_WIDTH / 2, 0), Math.max(0, area.width - TOOLTIP_WIDTH));
        setHover({ id, label, items, left });
    };
    const columnProps = (id: string, label: string, items: DayItem[]) =>
        groups && items.length > 0
            ? {
                  tabIndex: 0,
                  role: "button" as const,
                  "aria-label": `${label}: ${items.length} ${items.length === 1 ? "revisão" : "revisões"}. Ver quais`,
                  onMouseEnter: (event: React.MouseEvent<HTMLElement>) => show(event.currentTarget, id, label, items),
                  onMouseLeave: () => setHover(null),
                  onFocus: (event: React.FocusEvent<HTMLElement>) => show(event.currentTarget, id, label, items),
                  onBlur: () => setHover(null),
                  onClick: (event: React.MouseEvent<HTMLElement>) => (hover?.id === id ? setHover(null) : show(event.currentTarget, id, label, items)),
              }
            : {};
    const overdueItems = groups ? Object.entries(groups).filter(([key]) => key < today).flatMap(([, list]) => list).sort((a, b) => a.key.localeCompare(b.key)) : [];

    let overdue = 0;
    for (const [key, count] of Object.entries(load)) if (key < today) overdue += count;

    const days = Array.from({ length: FORECAST_DAYS }, (_, offset) => {
        const key = addDays(today, offset);
        const weekday = new Date(`${key}T00:00:00Z`).getUTCDay();
        return { key, count: load[key] ?? 0, label: offset === 0 ? "hoje" : WEEKDAYS[weekday], date: key.slice(8, 10), weekend: weekday === 0 || weekday === 6 };
    });

    const todayCount = days[0].count;
    const tomorrowCount = days[1].count;
    const nextWeek = days.slice(2, 8).reduce((sum, day) => sum + day.count, 0);
    const later = Object.entries(load).reduce((sum, [key, count]) => (key > days[days.length - 1].key ? sum + count : sum), 0);
    const overLimit = limit !== null && todayCount > limit;

    // Altura das barras: o maior valor (ou o limite) ocupa a altura toda.
    const peak = Math.max(1, overdue, limit ?? 0, ...days.map((day) => day.count));
    const height = (count: number) => (count > 0 ? Math.max(6, round((count / peak) * 100)) : 0);

    return (
        <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard icon={AlertTriangle} label="Atrasadas" value={overdue} tone="danger" hint={overdue > 0 ? "comece por elas" : "tudo em dia"} />
                <StatCard
                    icon={Sun}
                    label="Para hoje"
                    value={todayCount}
                    tone={overLimit ? "warning" : "accent"}
                    hint={limit !== null ? (overLimit ? `acima do limite de ${limit}/dia` : `limite de ${limit}/dia`) : undefined}
                />
                <StatCard icon={CalendarClock} label="Amanhã" value={tomorrowCount} />
                <StatCard icon={CalendarDays} label="Em 2 a 7 dias" value={nextWeek} hint={later > 0 ? `+${later} mais adiante` : undefined} />
            </dl>

            <section className="glass relative z-20 rounded-2xl p-4 sm:p-5" aria-label="Previsão de revisões dos próximos 14 dias">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold">Próximos 14 dias</h2>
                    <p className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1"><span aria-hidden className="h-2 w-3 rounded-sm bg-red-500/70" /> atrasadas</span>
                        <span className="flex items-center gap-1"><span aria-hidden className="h-2 w-3 rounded-sm bg-primary/70" /> no limite</span>
                        {limit !== null && (
                            <>
                                <span className="flex items-center gap-1"><span aria-hidden className="h-2 w-3 rounded-sm bg-amber-500/70" /> acima do limite</span>
                                <span className="flex items-center gap-1"><span aria-hidden className="h-3 border-l-2 border-dashed border-amber-500" /> limite ({limit}/dia)</span>
                            </>
                        )}
                    </p>
                </div>

                <div data-tooltip-area className="relative" onMouseLeave={() => setHover(null)}>
                <div className="overflow-x-auto pb-1">
                    <div className="min-w-[34rem]">
                        {/* A área das barras tem altura fixa: o limite e as barras usam a mesma escala (% da altura). */}
                        <div className="relative mt-5 flex h-24 items-end gap-1.5">
                            <div className={cn("relative h-full flex-1 rounded-md focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none", overdueItems.length > 0 && "cursor-pointer")} {...columnProps("overdue", "Atrasadas", overdueItems)}>
                                <div className="absolute inset-x-0 bottom-0 rounded-t-md bg-red-500/70" style={{ height: `${height(overdue)}%` }} />
                                {overdue > 0 && (
                                    <span className="absolute inset-x-0 text-center text-xs font-semibold tabular-nums text-red-600 dark:text-red-400" style={{ bottom: `calc(${height(overdue)}% + 2px)` }}>
                                        {overdue}
                                    </span>
                                )}
                            </div>
                            <span aria-hidden className="mx-0.5 h-full w-px bg-border" />
                            {days.map((day) => {
                                const above = limit !== null && day.count > limit;
                                return (
                                    <div
                                        key={day.key}
                                        className={cn("relative h-full flex-1 rounded-md focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none", day.count > 0 && groups && "cursor-pointer")}
                                        title={groups ? undefined : `${day.date}/${day.key.slice(5, 7)}: ${day.count} ${day.count === 1 ? "revisão" : "revisões"}`}
                                        {...columnProps(day.key, `${day.label === "hoje" ? "Hoje" : day.label} ${shortDate(day.key)}`, groups?.[day.key] ?? [])}
                                    >
                                        <div
                                            className={cn("absolute inset-x-0 bottom-0 rounded-t-md", above ? "bg-amber-500/70" : day.label === "hoje" ? "bg-primary" : "bg-primary/70")}
                                            style={{ height: `${height(day.count)}%` }}
                                        />
                                        {day.count > 0 && (
                                            <span className="absolute inset-x-0 text-center text-xs font-semibold tabular-nums" style={{ bottom: `calc(${height(day.count)}% + 2px)` }}>
                                                {day.count}
                                            </span>
                                        )}
                                    </div>
                                );
                            })}

                            {limit !== null && (
                                <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-amber-500/80" style={{ bottom: `${round((limit / peak) * 100)}%` }} />
                            )}
                        </div>

                        <div className="mt-1.5 flex gap-1.5 text-[10px] text-muted-foreground">
                            <span className="flex-1 text-center">atras.</span>
                            <span aria-hidden className="mx-0.5 w-px" />
                            {days.map((day) => (
                                <span key={day.key} className={cn("flex-1 text-center leading-tight", day.weekend && "opacity-60", day.label === "hoje" && "font-semibold text-foreground")}>
                                    {day.label}
                                    <br />
                                    {day.date}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>

                {hover && (
                    <div
                        role="tooltip"
                        className="pointer-events-none absolute top-full z-30 mt-1 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg"
                        style={{ left: hover.left, width: TOOLTIP_WIDTH, maxWidth: "100%" }}
                    >
                        <p className="mb-2 text-xs font-semibold">
                            {hover.label} <span className="font-normal text-muted-foreground">· {hover.items.length} {hover.items.length === 1 ? "revisão" : "revisões"}</span>
                        </p>
                        <ul className="flex flex-col gap-1.5">
                            {hover.items.slice(0, MAX_LISTED).map((item) => (
                                <li key={item.id} className="flex items-start gap-2 text-xs">
                                    <span aria-hidden className="mt-1 size-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium">{item.title}</span>
                                        <span className="block truncate text-muted-foreground">
                                            {item.subject}
                                            {hover.id === "overdue" ? ` · venceu em ${shortDate(item.key)}` : ""}
                                        </span>
                                    </span>
                                    <span className="shrink-0 rounded-full bg-foreground/8 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">{item.step}ª</span>
                                </li>
                            ))}
                        </ul>
                        {hover.items.length > MAX_LISTED && <p className="mt-2 text-xs text-muted-foreground">+{hover.items.length - MAX_LISTED} {hover.items.length - MAX_LISTED === 1 ? "outra" : "outras"}</p>}
                    </div>
                )}
                </div>
            </section>
        </div>
    );
}
