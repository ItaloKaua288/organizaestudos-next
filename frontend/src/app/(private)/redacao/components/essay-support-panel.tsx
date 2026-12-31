"use client";

import { normalizeText } from "@/app/(private)/desempenho/components/performance-utils";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { EssaySkeleton } from "@/types/essaySkeleton";
import { Repertoire } from "@/types/repertoire";
import { BookMarked, ChevronRight, Copy, NotebookPen, Star, StickyNote, Workflow } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { TYPE_META } from "./repertoire-utils";

const MAX_SCRATCH = 10000;
const TABS = [["notes", "Anotações", StickyNote], ["repertoires", "Repertórios", BookMarked], ["skeletons", "Esqueletos", Workflow]] as const;

const repertoireText = (item: Repertoire) => [item.content || item.title, item.source && `(${item.source})`].filter(Boolean).join(" ");
const skeletonText = (item: EssaySkeleton) =>
    [item.name, ...item.sections.map((section, i) => `${i + 1}. ${section.title}${section.content ? `\n${section.content}` : ""}`)].join("\n\n");

async function copyText(text: string) {
    try {
        await navigator.clipboard.writeText(text);
        toast.success("Copiado!");
    } catch {
        toast.error("Não foi possível copiar.");
    }
}

type Props = {
    scratch: string;
    onScratch: (value: string) => void;
    repertoires: Repertoire[];
    skeletons: EssaySkeleton[];
};

/** Painel ao lado da folha: anotações, repertórios e esqueletos sem sair da escrita. */
export function EssaySupportPanel({ scratch, onScratch, repertoires, skeletons }: Props) {
    const [tab, setTab] = useState<(typeof TABS)[number][0]>("notes");
    const [query, setQuery] = useState("");
    const [axis, setAxis] = useState("");
    const [onlyFavorites, setOnlyFavorites] = useState(false);

    const needle = normalizeText(query);
    const matches = (favorite: boolean, ...texts: string[]) =>
        (!onlyFavorites || favorite) && (needle === "" || normalizeText(texts.join(" ")).includes(needle));
    const byFavorite = (a: { favorite: boolean }, b: { favorite: boolean }) => Number(b.favorite) - Number(a.favorite);

    const axes = [...new Set(repertoires.flatMap((item) => item.axes))].sort((a, b) => a.localeCompare(b));
    const shownRepertoires = repertoires
        .filter((item) => (!axis || item.axes.includes(axis)) && matches(item.favorite, item.title, item.source, item.content, item.usage, item.axes.join(" ")))
        .sort(byFavorite);
    const shownSkeletons = skeletons
        .filter((item) => matches(item.favorite, item.name, item.description, skeletonText(item)))
        .sort(byFavorite);

    const toNotes = (text: string) => {
        const next = scratch.trim() ? `${scratch.trimEnd()}\n\n${text}` : text;
        if (next.length > MAX_SCRATCH) return toast.error("As anotações estão cheias.");
        onScratch(next);
        toast.success("Adicionado às anotações.");
    };

    const actions = (name: string, text: string) => (
        <div className="flex flex-wrap gap-1">
            <button type="button" onClick={() => toNotes(text)} aria-label={`Levar para as anotações: ${name}`} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium hover:bg-foreground/10">
                <NotebookPen className="size-3.5" aria-hidden /> Para anotações
            </button>
            <button type="button" onClick={() => void copyText(text)} aria-label={`Copiar: ${name}`} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium hover:bg-foreground/10">
                <Copy className="size-3.5" aria-hidden /> Copiar
            </button>
        </div>
    );

    const total = tab === "repertoires" ? repertoires.length : skeletons.length;
    const shown = tab === "repertoires" ? shownRepertoires.length : shownSkeletons.length;

    return (
        <section aria-label="Apoio à escrita" className="order-first flex h-96 shrink-0 flex-col gap-2 border-b p-3 lg:order-none lg:h-auto lg:w-80 lg:border-b-0 lg:border-l">
            <div role="tablist" aria-label="Apoio à escrita" className="flex gap-1 rounded-xl border bg-foreground/4 p-1 text-xs">
                {TABS.map(([key, label, TabIcon]) => (
                    <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setQuery(""); }}
                        className={cn("flex flex-1 flex-col items-center gap-1 rounded-lg px-1 py-1.5 transition-colors", tab === key ? "bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:text-foreground")}>
                        <TabIcon className="size-4" aria-hidden />
                        {label}
                    </button>
                ))}
            </div>

            {tab === "notes" ? (
                <textarea aria-label="Anotações e ideias" lang="pt-BR" value={scratch} maxLength={MAX_SCRATCH} onChange={(event) => onScratch(event.target.value)}
                    placeholder="Tese, argumentos, repertório, trechos soltos…"
                    className="min-h-0 flex-1 resize-none rounded-sm bg-white p-4 text-sm leading-relaxed text-slate-900 shadow-lg outline-none placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-ring" />
            ) : total === 0 ? (
                <p className="px-2 py-8 text-center text-sm text-muted-foreground">
                    {tab === "repertoires" ? "Nenhum repertório cadastrado. Adicione na aba Repertório da página de redação." : "Nenhum esqueleto cadastrado. Crie na aba Esqueleto da página de redação."}
                </p>
            ) : (
                <>
                    <div className="flex gap-2">
                        <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar" aria-label="Buscar" />
                        <button type="button" aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites((value) => !value)} title="Só favoritos" aria-label="Só favoritos"
                            className="shrink-0 rounded-xl border px-2.5 aria-pressed:bg-foreground/10">
                            <Star className={cn("size-4", onlyFavorites && "fill-amber-400 text-amber-400")} />
                        </button>
                    </div>
                    {tab === "repertoires" && axes.length > 0 && (
                        <select value={axis} onChange={(event) => setAxis(event.target.value)} aria-label="Filtrar por eixo temático" className="h-9 shrink-0 rounded-xl border bg-popover px-2 text-sm">
                            <option value="">Todos os eixos temáticos</option>
                            {axes.map((name) => <option key={name} value={name}>{name}</option>)}
                        </select>
                    )}

                    <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
                        {shown === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Nada encontrado.</li>}

                        {tab === "repertoires" && shownRepertoires.map((item) => {
                            const Icon = TYPE_META[item.type].icon;
                            return (
                                <li key={item.id} className="shrink-0 rounded-xl bg-foreground/5 p-2">
                                    <details className="group">
                                        <summary className="flex cursor-pointer list-none items-start gap-2 rounded-lg p-1">
                                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Icon className="size-4" aria-hidden /></span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm font-medium leading-snug">{item.title}</span>
                                                <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                                    <span className="truncate">{[TYPE_META[item.type].label, item.source].filter(Boolean).join(" · ")}</span>
                                                </span>
                                            </span>
                                            {item.favorite && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Favorito" />}
                                            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
                                        </summary>
                                        <div className="flex flex-col gap-2 px-1 pt-2 text-sm">
                                            {item.content && <p className="whitespace-pre-wrap border-l-2 border-primary/40 pl-2">{item.content}</p>}
                                            {item.usage && <p className="text-muted-foreground"><span className="font-medium text-foreground">Como usar: </span>{item.usage}</p>}
                                            {actions(item.title, repertoireText(item))}
                                        </div>
                                    </details>
                                </li>
                            );
                        })}

                        {tab === "skeletons" && shownSkeletons.map((item) => (
                            <li key={item.id} className="shrink-0 rounded-xl bg-foreground/5 p-2">
                                <details className="group">
                                    <summary className="flex cursor-pointer list-none items-start gap-2 rounded-lg p-1">
                                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Workflow className="size-4" aria-hidden /></span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-sm font-medium leading-snug">{item.name}</span>
                                            {item.description && <span className="mt-0.5 block text-xs text-muted-foreground">{item.description}</span>}
                                        </span>
                                        {item.favorite && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Favorito" />}
                                        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
                                    </summary>
                                    <div className="flex flex-col gap-2 px-1 pt-2">
                                        <ol className="flex flex-col gap-2">
                                            {item.sections.map((section, index) => (
                                                <li key={index} className="flex gap-2 text-sm">
                                                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-medium text-primary">{index + 1}</span>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="font-semibold">{section.title}</p>
                                                        {section.content && <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground">{section.content}</p>}
                                                    </div>
                                                </li>
                                            ))}
                                        </ol>
                                        {actions(item.name, skeletonText(item))}
                                    </div>
                                </details>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    );
}
