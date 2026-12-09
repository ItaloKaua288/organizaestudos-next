"use client";

import { getAdminUserDetailsAction } from "@/actions/admin.actions";
import { cn } from "@/lib/utils";
import { AdminProfileDetails, AdminTopic } from "@/types/admin";
import { Check, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { count, formatDate } from "./admin-utils";

type State = { phase: "loading" } | { phase: "error" } | { phase: "ready"; profiles: AdminProfileDetails[] };

const isDone = (topic: AdminTopic) => topic.status === "CONCLUIDO" || topic.status === "CONCLUIDA";

/** Perfis de estudo do usuário e, dentro de cada um, as matérias com a lista de assuntos. */
export function UserProfiles({ userId }: { userId: string }) {
    const [state, setState] = useState<State>({ phase: "loading" });
    const [selected, setSelected] = useState(0);
    const [openSubject, setOpenSubject] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        void getAdminUserDetailsAction(userId).then((result) => {
            if (!cancelled) setState(result.status === "ok" ? { phase: "ready", profiles: result.profiles } : { phase: "error" });
        });
        return () => {
            cancelled = true;
        };
    }, [userId]);

    if (state.phase === "loading") {
        return <div className="h-24 animate-pulse rounded-xl bg-foreground/10" aria-label="Carregando perfis e assuntos" />;
    }
    if (state.phase === "error") {
        return <p className="text-muted-foreground">Não foi possível carregar os perfis e assuntos.</p>;
    }
    if (state.profiles.length === 0) {
        return <p className="text-muted-foreground">Este usuário ainda não tem perfis de estudo.</p>;
    }

    const profile = state.profiles[Math.min(selected, state.profiles.length - 1)];
    const totalTopics = profile.subjects.reduce((sum, subject) => sum + subject.topics.length, 0);

    return (
        <div className="space-y-3 border-t border-border pt-3">
            <div role="group" aria-label="Perfis de estudo" className="flex flex-wrap gap-2">
                {state.profiles.map((item, index) => (
                    <button
                        key={item._id}
                        type="button"
                        aria-pressed={index === selected}
                        onClick={() => {
                            setSelected(index);
                            setOpenSubject(null);
                        }}
                        className={cn(
                            "h-8 max-w-full cursor-pointer truncate rounded-full px-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                            index === selected ? "bg-primary text-primary-foreground" : "bg-foreground/8 hover:bg-foreground/15"
                        )}
                    >
                        {item.name}
                    </button>
                ))}
            </div>

            <p className="text-xs text-muted-foreground">
                {profile.examDate ? `Prova em ${formatDate(profile.examDate)}` : "Sem data de prova"}
                {" · "}
                {count(profile.subjects.length, "matéria", "matérias")}, {count(totalTopics, "assunto", "assuntos")}
            </p>

            {profile.subjects.length === 0 ? (
                <p className="text-muted-foreground">Nenhuma matéria neste perfil.</p>
            ) : (
                <ul className="space-y-1">
                    {profile.subjects.map((subject) => {
                        const key = `${profile._id}-${subject._id}`;
                        const open = openSubject === key;
                        const done = subject.topics.filter(isDone).length;
                        const main = subject.topics.filter((topic) => !topic.parentId);
                        return (
                            <li key={subject._id}>
                                <button
                                    type="button"
                                    aria-expanded={open}
                                    onClick={() => setOpenSubject(open ? null : key)}
                                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors outline-none hover:bg-foreground/8 focus-visible:ring-3 focus-visible:ring-ring/40"
                                >
                                    <ChevronRight aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-90")} />
                                    <span aria-hidden className="size-2.5 shrink-0 rounded-full ring-1 ring-foreground/15" style={{ backgroundColor: subject.color }} />
                                    <span className={cn("min-w-0 flex-1 truncate", !subject.active && "text-muted-foreground")}>{subject.title}</span>
                                    {!subject.active && <span className="text-xs text-muted-foreground">desativada</span>}
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                        {done} de {subject.topics.length}
                                    </span>
                                </button>

                                {open && (
                                    <ul className="mt-1 mb-2 ml-8 space-y-1 border-l border-border pl-3">
                                        {subject.topics.length === 0 && <li className="text-muted-foreground">Nenhum assunto.</li>}
                                        {main.map((topic) => (
                                            <TopicItem key={topic._id} topic={topic} subtopics={subject.topics.filter((item) => item.parentId === topic._id)} />
                                        ))}
                                    </ul>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

function TopicItem({ topic, subtopics }: { topic: AdminTopic; subtopics: AdminTopic[] }) {
    return (
        <li>
            <TopicLine topic={topic} />
            {subtopics.length > 0 && (
                <ul className="mt-1 ml-5 space-y-1">
                    {subtopics.map((child) => (
                        <li key={child._id}>
                            <TopicLine topic={child} />
                        </li>
                    ))}
                </ul>
            )}
        </li>
    );
}

function TopicLine({ topic }: { topic: AdminTopic }) {
    const done = isDone(topic);
    return (
        <div className="flex items-start gap-2">
            <span
                aria-hidden
                className={cn("mt-1 flex size-4 shrink-0 items-center justify-center rounded-full", done ? "bg-primary text-primary-foreground" : "border border-foreground/30")}
            >
                {done && <Check className="size-3" />}
            </span>
            <span className={cn("min-w-0 wrap-anywhere", done && "text-muted-foreground")}>{topic.title}</span>
            <span className="sr-only">{done ? "Concluído" : "Em andamento"}</span>
        </div>
    );
}
