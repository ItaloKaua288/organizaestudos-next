"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Essay } from "@/types/essay";
import { AlertTriangle } from "lucide-react";
import { useMemo } from "react";
import { errorStats } from "./essay-analysis";

const round = (value: number) => Math.round(value * 100) / 100;

/** Ranking dos erros que mais aparecem nas redações. */
export function EssayErrors({ essays }: { essays: Essay[] }) {
    const stats = useMemo(() => errorStats(essays), [essays]);
    const total = essays.length;
    const marked = essays.filter((essay) => essay.errors.length > 0).length;

    if (stats.length === 0) {
        return (
            <Card>
                <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
                    <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><AlertTriangle className="size-6" aria-hidden /></span>
                    <p className="font-medium">Nenhum erro marcado ainda</p>
                    <p className="mx-auto max-w-md text-sm text-muted-foreground">
                        Ao registrar ou editar uma redação, marque os erros que o corretor apontou. Aqui você vê quais se repetem mais.
                    </p>
                </CardContent>
            </Card>
        );
    }

    const top = stats[0];
    const max = top.count;
    const recurring = stats.filter((stat) => stat.recent >= 2).length;

    return (
        <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-foreground/5 px-3.5 py-3">
                    <span className="text-xs text-muted-foreground">Erro mais frequente</span>
                    <span className="truncate text-xl font-semibold leading-tight">{top.name}</span>
                    <span className="text-xs text-muted-foreground">em {top.count} de {total} {total === 1 ? "redação" : "redações"}</span>
                </div>
                <div className="flex flex-col gap-0.5 rounded-xl bg-foreground/5 px-3.5 py-3">
                    <span className="text-xs text-muted-foreground">Erros diferentes</span>
                    <span className="text-xl font-semibold leading-tight tabular-nums">{stats.length}</span>
                    <span className="text-xs text-muted-foreground">{marked} de {total} redações com erros marcados</span>
                </div>
                <div className="flex flex-col gap-0.5 rounded-xl bg-foreground/5 px-3.5 py-3">
                    <span className="text-xs text-muted-foreground">Repetidos nas últimas redações</span>
                    <span className={cn("text-xl font-semibold leading-tight tabular-nums", recurring > 0 && "text-red-600 dark:text-red-400")}>{recurring}</span>
                    <span className="text-xs text-muted-foreground">{recurring > 0 ? "apareceram em 2 ou mais das últimas 3" : "nenhum se repetiu nas últimas 3"}</span>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Onde melhorar</CardTitle>
                    <CardDescription>Os erros que mais se repetem, do mais frequente para o menos. As redações sem erros marcados contam no total.</CardDescription>
                </CardHeader>
                <CardContent>
                    <ol className="flex flex-col gap-3">
                        {stats.map((stat, index) => (
                            <li key={stat.name} className="flex flex-col gap-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                                    <span className="flex min-w-0 items-center gap-2">
                                        <span className="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">{index + 1}º</span>
                                        <span className="truncate font-medium">{stat.name}</span>
                                        {stat.recent >= 2 && <span className="shrink-0 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-medium text-red-600 dark:text-red-400">repetido recentemente</span>}
                                    </span>
                                    <span className="text-xs tabular-nums text-muted-foreground">
                                        <span className="font-semibold text-foreground">{stat.count}</span> de {total} · últimas 3: {stat.recent}
                                    </span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-foreground/10" role="img" aria-label={`${stat.name}: ${stat.count} de ${total} redações`}>
                                    <div className="h-full rounded-full bg-red-500/70" style={{ width: `${round((stat.count / max) * 100)}%` }} />
                                </div>
                            </li>
                        ))}
                    </ol>
                </CardContent>
            </Card>
        </div>
    );
}
