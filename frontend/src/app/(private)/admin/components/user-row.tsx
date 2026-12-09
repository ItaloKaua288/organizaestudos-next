"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AdminUser } from "@/types/admin";
import { ChevronDown, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { UserProfiles } from "./user-profiles";
import { accessText, count, daysSince, formatDate, formatStudyTime, getInitials, relativeDays } from "./admin-utils";

const accessRelative = (value: string, now: number) => {
    const days = daysSince(value, now);
    return days === null ? undefined : relativeDays(days).replace(/^./, (letter) => letter.toUpperCase());
};

interface UserRowProps {
    user: AdminUser;
    now: number;
    /** true quando a linha é da própria conta de quem está logado. */
    isSelf: boolean;
    onEdit: (user: AdminUser) => void;
    onDelete: (user: AdminUser) => void;
}

/** Uma linha da lista de usuários: quem é, quanto já usou, quando acessou e as ações. */
export function UserRow({ user, now, isSelf, onEdit, onDelete }: UserRowProps) {
    const [expanded, setExpanded] = useState(false);

    const hasTopics = user.topicsCount > 0;
    const percent = hasTopics ? (user.concludedTopicsCount / user.topicsCount) * 100 : 0;
    const detailsId = `admin-details-${user._id}`;

    const accuracy = user.questionsTotal > 0 ? Math.round((user.questionsCorrect / user.questionsTotal) * 100) : null;
    const details: { label: string; value: string; hint?: string }[] = [
        {
            label: "Questões respondidas",
            value: user.questionsTotal > 0 ? user.questionsTotal.toLocaleString("pt-BR") : "Nenhuma",
            hint: accuracy !== null ? `${accuracy}% de acerto` : undefined,
        },
        {
            label: "Última questão",
            value: user.lastQuestionAt ? formatDate(user.lastQuestionAt) : "—",
            hint: user.lastQuestionAt ? accessRelative(user.lastQuestionAt, now) : undefined,
        },
        {
            label: "Tempo de estudo",
            value: user.totalStudyTime > 0 ? formatStudyTime(user.totalStudyTime) : "Nenhum registrado",
        },
        {
            label: "Flashcards",
            value: user.flashcardsCount > 0 ? count(user.flashcardsCount, "cartão", "cartões") : "Nenhum",
            hint: user.decksCount > 0 ? count(user.decksCount, "baralho", "baralhos") : undefined,
        },
        {
            label: "Redações",
            value: user.essaysCount > 0 ? user.essaysCount.toLocaleString("pt-BR") : "Nenhuma",
            hint: user.lastEssayAt ? `Última em ${formatDate(user.lastEssayAt)}` : undefined,
        },
        {
            label: "Questões erradas",
            value: user.wrongQuestionsTotal > 0 ? user.wrongQuestionsTotal.toLocaleString("pt-BR") : "Nenhuma",
            hint: user.wrongQuestionsTotal > 0 ? `${user.wrongQuestionsPending.toLocaleString("pt-BR")} pendentes` : undefined,
        },
        { label: "Último acesso", value: formatDate(user.lastLogin, true) },
        { label: "Cadastro", value: formatDate(user.createdAt, true) },
        {
            label: "E-mail",
            value: user.isVerified ? "Verificado" : "Não verificado",
        },
    ];

    return (
        <li className="relative py-4 transition-colors hover:bg-foreground/4 sm:-mx-3 sm:rounded-xl sm:px-3">
            <div className="grid gap-x-6 gap-y-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto] md:items-center">
                <div className="flex min-w-0 items-center gap-3 max-md:pr-28">
                    <div
                        aria-hidden
                        className={cn(
                            "flex size-11 shrink-0 items-center justify-center rounded-xl font-heading text-base font-semibold",
                            user.isAdmin ? "bg-primary/15 text-primary" : "bg-foreground/8 text-muted-foreground"
                        )}
                    >
                        {getInitials(user.name)}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <p className="font-medium wrap-anywhere">{user.name}</p>
                            {user.isAdmin && <Badge>Admin</Badge>}
                            {isSelf && <Badge variant="outline">Você</Badge>}
                            {!user.isVerified && <Badge variant="secondary">E-mail não verificado</Badge>}
                        </div>
                        <p className="truncate text-sm text-muted-foreground">{user.email}</p>
                    </div>
                </div>

                <div className="space-y-1.5">
                    {hasTopics ? (
                        <>
                            <p className="text-sm">
                                <span className="font-semibold tabular-nums">
                                    {user.concludedTopicsCount.toLocaleString("pt-BR")}
                                </span>{" "}
                                de <span className="tabular-nums">{user.topicsCount.toLocaleString("pt-BR")}</span> assuntos
                                concluídos
                            </p>
                            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
                                <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                            </div>
                        </>
                    ) : (
                        <p className="text-sm text-muted-foreground">Nenhum assunto cadastrado</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                        {count(user.subjectsCount, "matéria", "matérias")}, {count(user.attachmentsCount, "anexo", "anexos")},{" "}
                        {count(user.notesCount, "nota", "notas")}
                        {user.totalStudyTime > 0 && `, ${formatStudyTime(user.totalStudyTime)} de estudo`}
                    </p>
                </div>

                <div className="space-y-0.5">
                    <p className="text-sm" title={formatDate(user.lastLogin, true)}>
                        {accessText(user.lastLogin, now)}
                    </p>
                    <p className="text-xs text-muted-foreground">Cadastro em {formatDate(user.createdAt)}</p>
                </div>

                <div className="flex items-center gap-1 max-md:absolute max-md:top-3.5 max-md:right-0 md:justify-self-end">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setExpanded((value) => !value)}
                        aria-expanded={expanded}
                        aria-controls={detailsId}
                        aria-label={`${expanded ? "Ocultar" : "Ver"} detalhes de ${user.name}`}
                        title={expanded ? "Ocultar detalhes" : "Ver detalhes"}
                    >
                        <ChevronDown
                            className={cn("transition-transform motion-reduce:transition-none", expanded && "rotate-180")}
                        />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onEdit(user)}
                        aria-label={`Editar ${user.name}`}
                        title="Editar"
                    >
                        <Pencil />
                    </Button>
                    <span title={isSelf ? "Você não pode excluir a sua própria conta." : "Excluir"}>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onDelete(user)}
                            disabled={isSelf}
                            aria-label={isSelf ? `Excluir ${user.name} (indisponível para a sua conta)` : `Excluir ${user.name}`}
                            className="text-destructive hover:text-destructive"
                        >
                            <Trash2 />
                        </Button>
                    </span>
                </div>
            </div>

            {expanded && (
                <div id={detailsId} className="mt-4 space-y-3 rounded-xl bg-foreground/5 p-4 text-sm">
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                        {details.map((item) => (
                            <div key={item.label} className="min-w-0">
                                <dt className="text-xs text-muted-foreground">{item.label}</dt>
                                <dd className="font-medium wrap-anywhere">{item.value}</dd>
                                {item.hint && <dd className="text-xs text-muted-foreground">{item.hint}</dd>}
                            </div>
                        ))}
                    </dl>

                    <UserProfiles userId={user._id} />
                </div>
            )}
        </li>
    );
}
