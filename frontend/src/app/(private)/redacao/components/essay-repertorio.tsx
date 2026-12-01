"use client";

import { createRepertoireAction, deleteRepertoireAction, updateRepertoireAction } from "@/actions/repertoire.actions";
import { normalizeText } from "@/app/(private)/desempenho/components/performance-utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { describeFailure, toastError, toastUndo } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import { Repertoire, RepertoireInput } from "@/types/repertoire";
import { BookMarked, Copy, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { RepertoireDialog } from "./repertoire-dialog";
import { TYPE_META } from "./repertoire-utils";

const toInput = (item: Repertoire, patch: Partial<RepertoireInput> = {}): RepertoireInput => ({
    type: item.type,
    title: item.title,
    source: item.source,
    content: item.content,
    usage: item.usage,
    axes: item.axes,
    favorite: item.favorite,
    ...patch,
});

async function copyText(text: string) {
    try {
        await navigator.clipboard.writeText(text);
        toast.success("Copiado!");
    } catch {
        toast.error("Não foi possível copiar.");
    }
}

function RepertoireCard({ item, disabled, onEdit, onDelete, onToggleFavorite, activeAxis, onAxis }: {
    item: Repertoire;
    disabled: boolean;
    onEdit: () => void;
    onDelete: () => void;
    onToggleFavorite: () => void;
    activeAxis: string | null;
    onAxis: (axis: string) => void;
}) {
    const meta = TYPE_META[item.type];
    const Icon = meta.icon;
    const copy = [item.content, item.source && `(${item.source})`].filter(Boolean).join(" ") || item.title;

    return (
        <Card size="sm">
            <CardContent className="flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                            <Icon className="size-3.5" aria-hidden /> {meta.label}
                        </p>
                        <h3 className="text-base font-semibold leading-snug text-balance">{item.title}</h3>
                        {item.source && <p className="mt-0.5 text-xs text-muted-foreground">{item.source}</p>}
                    </div>
                    <div className="flex shrink-0 items-center">
                        <Button type="button" variant="ghost" size="icon-sm" onClick={onToggleFavorite} disabled={disabled} aria-pressed={item.favorite} aria-label={item.favorite ? `Tirar dos favoritos: ${item.title}` : `Favoritar: ${item.title}`} title={item.favorite ? "Tirar dos favoritos" : "Favoritar"}>
                            <Star className={cn("size-4", item.favorite && "fill-amber-400 text-amber-400")} />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" onClick={() => void copyText(copy)} aria-label={`Copiar: ${item.title}`} title="Copiar conteúdo e fonte">
                            <Copy className="size-4" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" onClick={onEdit} disabled={disabled} aria-label={`Editar: ${item.title}`} title="Editar">
                            <Pencil className="size-4" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" onClick={onDelete} disabled={disabled} aria-label={`Excluir: ${item.title}`} title="Excluir" className="hover:text-destructive">
                            <Trash2 className="size-4" />
                        </Button>
                    </div>
                </div>

                {item.content && <p className="whitespace-pre-wrap border-l-2 border-primary/40 pl-3 text-sm leading-relaxed">{item.content}</p>}
                {item.usage && (
                    <p className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">Como usar: </span>
                        {item.usage}
                    </p>
                )}

                {item.axes.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5" aria-label="Eixos temáticos">
                        {item.axes.map((axis) => (
                            <li key={axis}>
                                <button
                                    type="button"
                                    onClick={() => onAxis(axis)}
                                    className={cn(
                                        "rounded-full px-2 py-0.5 text-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                                        activeAxis?.toLowerCase() === axis.toLowerCase() ? "bg-primary/20 text-primary" : "bg-foreground/6 text-muted-foreground hover:bg-foreground/12"
                                    )}
                                >
                                    {axis}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}

/** Banco de repertório: busca, filtros por eixo e tipo, favoritos e cadastro. */
export function EssayRepertorio({ repertoires }: { repertoires: Repertoire[] }) {
    const router = useRouter();
    const [query, setQuery] = useState("");
    const [axis, setAxis] = useState<string | null>(null);
    const [type, setType] = useState<string>("ALL");
    const [onlyFavorites, setOnlyFavorites] = useState(false);
    const [editing, setEditing] = useState<Repertoire | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [isBusy, setIsBusy] = useState(false);

    const axisCounts = useMemo(() => {
        const counts = new Map<string, { name: string; count: number }>();
        for (const item of repertoires) {
            for (const name of item.axes) {
                const key = name.toLowerCase();
                const entry = counts.get(key) ?? { name, count: 0 };
                entry.count += 1;
                counts.set(key, entry);
            }
        }
        return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    }, [repertoires]);

    const usedTypes = useMemo(() => [...new Set(repertoires.map((item) => item.type))], [repertoires]);

    const needle = normalizeText(query);
    const filtered = repertoires.filter((item) => {
        if (onlyFavorites && !item.favorite) return false;
        if (type !== "ALL" && item.type !== type) return false;
        if (axis && !item.axes.some((name) => name.toLowerCase() === axis.toLowerCase())) return false;
        if (needle === "") return true;
        return normalizeText([item.title, item.source, item.content, item.usage, item.axes.join(" ")].join(" ")).includes(needle);
    });
    const filtering = needle !== "" || axis !== null || type !== "ALL" || onlyFavorites;

    const openNew = () => {
        setEditing(null);
        setDialogOpen(true);
    };

    const save = async (input: RepertoireInput) => {
        if (isBusy) return;
        setIsBusy(true);
        const id = "repertoire-save";
        toast.loading("Salvando repertório...", { id });
        try {
            const result = editing ? await updateRepertoireAction(editing.id, input) : await createRepertoireAction(input);
            if (result.success) {
                toast.success(result.message, { id });
                setDialogOpen(false);
                router.refresh();
            } else {
                toastError(describeFailure("Não foi possível salvar o repertório", result.message), { id });
            }
        } catch (error) {
            toastError(describeFailure("Erro ao salvar o repertório", error), { id, retry: () => void save(input) });
        } finally {
            setIsBusy(false);
        }
    };

    const toggleFavorite = async (item: Repertoire) => {
        if (isBusy) return;
        setIsBusy(true);
        try {
            const result = await updateRepertoireAction(item.id, toInput(item, { favorite: !item.favorite }));
            if (result.success) router.refresh();
            else toastError(describeFailure("Não foi possível atualizar o favorito", result.message));
        } catch (error) {
            toastError(describeFailure("Erro ao atualizar o favorito", error));
        } finally {
            setIsBusy(false);
        }
    };

    const remove = async (item: Repertoire) => {
        if (isBusy) return;
        setIsBusy(true);
        try {
            const result = await deleteRepertoireAction(item.id);
            if (!result.success) {
                toastError(describeFailure("Não foi possível excluir o repertório", result.message));
                return;
            }
            router.refresh();
            toastUndo("Repertório excluído.", async () => {
                const restored = await createRepertoireAction(toInput(item));
                if (restored.success) router.refresh();
                else toastError(describeFailure("Não foi possível desfazer", restored.message));
            });
        } catch (error) {
            toastError(describeFailure("Erro ao excluir o repertório", error));
        } finally {
            setIsBusy(false);
        }
    };

    const clear = () => {
        setQuery("");
        setAxis(null);
        setType("ALL");
        setOnlyFavorites(false);
    };

    return (
        <div className="flex flex-col gap-4">
            {repertoires.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><BookMarked className="size-6" aria-hidden /></span>
                        <div>
                            <p className="font-medium">Seu banco de repertório está vazio</p>
                            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                                Guarde citações, livros, filmes, dados e fatos históricos por eixo temático, para encontrar na hora o que usar em cada redação.
                            </p>
                        </div>
                        <Button onClick={openNew}><Plus className="size-4" /> Adicionar primeiro repertório</Button>
                    </CardContent>
                </Card>
            ) : (
                <>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative min-w-48 flex-1">
                            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar no repertório" aria-label="Buscar no repertório" className="pl-9" />
                        </div>
                        <select
                            value={type}
                            onChange={(event) => setType(event.target.value)}
                            aria-label="Filtrar por tipo"
                            className="h-9 rounded-xl border border-input bg-foreground/4 px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                        >
                            <option value="ALL">Todos os tipos</option>
                            {usedTypes.map((key) => (
                                <option key={key} value={key}>{TYPE_META[key].label}</option>
                            ))}
                        </select>
                        <Button variant={onlyFavorites ? "secondary" : "outline"} size="sm" aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites((value) => !value)}>
                            <Star className={cn("size-4", onlyFavorites && "fill-amber-400 text-amber-400")} /> Favoritos
                        </Button>
                        <Button size="sm" onClick={openNew} disabled={isBusy}>
                            <Plus className="size-4" /> Novo
                        </Button>
                    </div>

                    {axisCounts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por eixo temático">
                            {axisCounts.map((entry) => (
                                <button
                                    key={entry.name}
                                    type="button"
                                    aria-pressed={axis?.toLowerCase() === entry.name.toLowerCase()}
                                    onClick={() => setAxis(axis?.toLowerCase() === entry.name.toLowerCase() ? null : entry.name)}
                                    className={cn(
                                        "rounded-full px-3 py-1 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                                        axis?.toLowerCase() === entry.name.toLowerCase() ? "bg-primary text-primary-foreground" : "bg-foreground/6 hover:bg-foreground/12"
                                    )}
                                >
                                    {entry.name} <span className="tabular-nums opacity-70">{entry.count}</span>
                                </button>
                            ))}
                        </div>
                    )}

                    <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground" aria-live="polite">
                        <span>
                            {filtered.length === 0 ? "Nenhum item encontrado." : `${filtered.length} ${filtered.length === 1 ? "item" : "itens"}${filtering ? ` de ${repertoires.length}` : ""}`}
                        </span>
                        {filtering && (
                            <button type="button" onClick={clear} className="flex items-center gap-1 rounded-full px-2 py-1 transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
                                <X className="size-3.5" aria-hidden /> Limpar filtros
                            </button>
                        )}
                    </p>

                    <div className="flex flex-col gap-3">
                        {filtered
                            .slice()
                            .sort((a, b) => Number(b.favorite) - Number(a.favorite))
                            .map((item) => (
                                <RepertoireCard
                                    key={item.id}
                                    item={item}
                                    disabled={isBusy}
                                    activeAxis={axis}
                                    onAxis={(name) => setAxis(axis?.toLowerCase() === name.toLowerCase() ? null : name)}
                                    onEdit={() => {
                                        setEditing(item);
                                        setDialogOpen(true);
                                    }}
                                    onDelete={() => void remove(item)}
                                    onToggleFavorite={() => void toggleFavorite(item)}
                                />
                            ))}
                    </div>
                </>
            )}

            <RepertoireDialog open={dialogOpen} onOpenChange={setDialogOpen} item={editing} knownAxes={axisCounts.map((entry) => entry.name)} isBusy={isBusy} onSubmit={(input) => void save(input)} />
        </div>
    );
}
