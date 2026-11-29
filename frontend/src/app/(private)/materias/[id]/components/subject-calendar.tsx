"use client";

import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

export type CalendarReview = { date: string; overdue: boolean };

/** "AAAA-MM-DD" -> data local ao meio-dia (evita virar o dia por causa do fuso). */
const toDate = (iso: string) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 12);
const label = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);

type SubjectCalendarProps = {
    /** Dias com questões registradas nesta matéria. */
    studyDates: string[];
    /** Datas das revisões pendentes (uma por assunto). */
    reviews: CalendarReview[];
    /** Dia da prova (AAAA-MM-DD) ou null. */
    examDate: string | null;
};

/** Calendário da matéria: dias estudados, revisões a vencer (ou atrasadas) e o dia da prova. */
export function SubjectCalendar({ studyDates, reviews, examDate }: SubjectCalendarProps) {
    const reviewDays = [...new Set(reviews.filter((review) => !review.overdue).map((review) => review.date))];
    const overdueDays = [...new Set(reviews.filter((review) => review.overdue).map((review) => review.date))];
    const nextReview = reviews.filter((review) => !review.overdue).map((review) => review.date).sort()[0];

    type LegendItem = { key: string; text: string; mark: React.ReactNode };
    const legend: LegendItem[] = [];
    if (studyDates.length > 0) legend.push({ key: "study", text: "Dia estudado", mark: <span className="size-1.5 rounded-full bg-emerald-500" /> });
    if (reviewDays.length > 0) legend.push({ key: "review", text: "Revisão", mark: <span className="size-3 rounded-sm ring-1 ring-inset ring-amber-500" /> });
    if (overdueDays.length > 0) legend.push({ key: "overdue", text: "Revisão atrasada", mark: <span className="size-3 rounded-sm bg-red-500/15 ring-1 ring-inset ring-red-500" /> });
    if (examDate) legend.push({ key: "exam", text: "Prova", mark: <span className="size-3 rounded-sm bg-violet-500/40" /> });

    return (
        <div className="flex w-full flex-col items-center gap-3">
            <Calendar
                className="w-full max-w-65 rounded-xl p-1"
                modifiers={{
                    study: studyDates.map(toDate),
                    review: reviewDays.map(toDate),
                    overdue: overdueDays.map(toDate),
                    exam: examDate ? [toDate(examDate)] : [],
                }}
                modifiersClassNames={{
                    study: "after:pointer-events-none after:absolute after:bottom-0.5 after:left-1/2 after:size-1.5 after:-translate-x-1/2 after:rounded-full after:bg-emerald-500",
                    review: "ring-1 ring-inset ring-amber-500 rounded-md",
                    overdue: "ring-1 ring-inset ring-red-500 bg-red-500/15 rounded-md",
                    exam: "bg-violet-500/40 font-semibold rounded-md",
                }}
                classNames={{
                    today: "rounded-md bg-primary text-primary-foreground font-semibold",
                }}
            />

            {legend.length > 0 ? (
                <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {legend.map((item) => (
                        <li key={item.key} className="flex items-center gap-1.5">
                            {item.mark}
                            {item.text}
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-center text-xs text-muted-foreground">Os dias estudados, as revisões e a prova aparecem aqui.</p>
            )}

            <div className={cn("flex w-full flex-col gap-0.5 text-xs text-muted-foreground", legend.length === 0 && "hidden")}>
                {nextReview && <p>Próxima revisão: <span className="font-medium text-foreground">{label(nextReview)}</span></p>}
                {overdueDays.length > 0 && <p className="text-red-600 dark:text-red-400">{reviews.filter((review) => review.overdue).length} {reviews.filter((review) => review.overdue).length === 1 ? "revisão atrasada" : "revisões atrasadas"}</p>}
                {examDate && <p>Prova em <span className="font-medium text-foreground">{label(examDate)}</span></p>}
            </div>
        </div>
    );
}
