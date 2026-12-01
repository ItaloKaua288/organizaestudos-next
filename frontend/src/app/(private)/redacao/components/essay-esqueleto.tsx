"use client";

import { createSkeletonAction, deleteSkeletonAction, updateSkeletonAction } from "@/actions/essaySkeleton.actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { describeFailure, toastError, toastUndo } from "@/lib/toast-feedback";
import { cn } from "@/lib/utils";
import { EssaySkeleton, EssaySkeletonInput } from "@/types/essaySkeleton";
import { ChevronDown, Copy, CopyPlus, Pencil, Plus, Star, Trash2, Workflow } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { SkeletonDialog } from "./skeleton-dialog";

const toInput = (item: EssaySkeleton, patch: Partial<EssaySkeletonInput> = {}): EssaySkeletonInput => ({
    name: item.name,
    description: item.description,
    sections: item.sections,
    favorite: item.favorite,
    ...patch,
});

const asText = (item: EssaySkeleton) =>
    [item.name, ...item.sections.map((section, index) => `${index + 1}. ${section.title}${section.content ? `\n${section.content}` : ""}`)].join("\n\n");

async function copyText(text: string) {
    try {
        await navigator.clipboard.writeText(text);
        toast.success("Esqueleto copiado!");
    } catch {
        toast.error("Não foi possível copiar.");
    }
}

function SkeletonCard({ item, disabled, onEdit, onDelete, onDuplicate, onToggleFavorite }: {
    item: EssaySkeleton;
    disabled: boolean;
    onEdit: () => void;
    onDelete: () => void;
    onDuplicate: () => void;
    onToggleFavorite: () => void;
}) {
    const [open, setOpen] = useState(true);

    return (
        <Card size="sm">
            <CardContent className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        <h3 className="text-base font-semibold leading-snug text-balance">{item.name}</h3>
                        {item.description && <p className="mt-0.5 text-sm text-muted-foreground">{item.description}</p>}
                        <p className="mt-1 text-xs text-muted-foreground">{item.sections.length} {item.sections.length === 1 ? "parte" : "partes"}</p>
                    </div>
                    <div className="flex shrink-0 items-center">
                        <Button type="button" variant="ghost" size="icon-sm" onClick={onToggleFavorite} disabled={disabled} aria-pressed={item.favorite} aria-label={item.favorite ? `Tirar dos favoritos: ${item.name}` : `Favoritar: ${item.name}`} title={item.favorite ? "Tirar dos favoritos" : "Favoritar"}>
                            <Star className={cn("size-4", item.favorite && "fill-amber-400 text-amber-400")} />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" onClick={() => void copyText(asText(item))} aria-label={`Copiar: ${item.name}`} title="Copiar esqueleto">
                            <Copy className="size-4" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" onClick={onDuplicate} disabled={disabled} aria-label={`Duplicar: ${item.name}`} title="Duplicar">
                            <CopyPlus className="size-4" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" onClick={onEdit} disabled={disabled} aria-label={`Editar: ${item.name}`} title="Editar">
                            <Pencil className="size-4" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" onClick={onDelete} disabled={disabled} aria-label={`Excluir: ${item.name}`} title="Excluir" className="hover:text-destructive">
                            <Trash2 className="size-4" />
                        </Button>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setOpen((value) => !value)}
                    aria-expanded={open}
                    className="flex items-center gap-1 self-start rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                    <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
                    {open ? "Ocultar partes" : "Ver partes"}
                </button>

                {open && (
                    <ol className="flex flex-col gap-2">
                        {item.sections.map((section, index) => (
                            <li key={`${section.title}-${index}`} className="flex gap-3 rounded-xl bg-foreground/5 p-3">
                                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-medium text-primary">{index + 1}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold">{section.title}</p>
                                    {section.content && <p className="mt-0.5 whitespace-pre-wrap text-sm text-muted-foreground">{section.content}</p>}
                                </div>
                            </li>
                        ))}
                    </ol>
                )}
            </CardContent>
        </Card>
    );
}

/** Esqueletos de redação cadastrados pelo usuário (modelos com as partes do texto). */
export function EssayEsqueleto({ skeletons }: { skeletons: EssaySkeleton[] }) {
    const router = useRouter();
    const [editing, setEditing] = useState<EssaySkeleton | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [isBusy, setIsBusy] = useState(false);

    const openNew = () => {
        setEditing(null);
        setDialogOpen(true);
    };

    const save = async (input: EssaySkeletonInput) => {
        if (isBusy) return;
        setIsBusy(true);
        const id = "skeleton-save";
        toast.loading("Salvando esqueleto...", { id });
        try {
            const result = editing ? await updateSkeletonAction(editing.id, input) : await createSkeletonAction(input);
            if (result.success) {
                toast.success(result.message, { id });
                setDialogOpen(false);
                router.refresh();
            } else {
                toastError(describeFailure("Não foi possível salvar o esqueleto", result.message), { id });
            }
        } catch (error) {
            toastError(describeFailure("Erro ao salvar o esqueleto", error), { id, retry: () => void save(input) });
        } finally {
            setIsBusy(false);
        }
    };

    const run = async (action: () => Promise<{ success: boolean; message: string }>, failure: string) => {
        if (isBusy) return false;
        setIsBusy(true);
        try {
            const result = await action();
            if (!result.success) {
                toastError(describeFailure(failure, result.message));
                return false;
            }
            router.refresh();
            return true;
        } catch (error) {
            toastError(describeFailure(failure, error));
            return false;
        } finally {
            setIsBusy(false);
        }
    };

    const toggleFavorite = (item: EssaySkeleton) => void run(() => updateSkeletonAction(item.id, toInput(item, { favorite: !item.favorite })), "Não foi possível atualizar o favorito");
    const duplicate = async (item: EssaySkeleton) => {
        if (await run(() => createSkeletonAction(toInput(item, { name: `${item.name} (cópia)`.slice(0, 100), favorite: false })), "Não foi possível duplicar")) toast.success("Esqueleto duplicado!");
    };
    const remove = async (item: EssaySkeleton) => {
        if (!(await run(() => deleteSkeletonAction(item.id), "Não foi possível excluir o esqueleto"))) return;
        toastUndo("Esqueleto excluído.", async () => {
            const restored = await createSkeletonAction(toInput(item));
            if (restored.success) router.refresh();
            else toastError(describeFailure("Não foi possível desfazer", restored.message));
        });
    };

    const sorted = [...skeletons].sort((a, b) => Number(b.favorite) - Number(a.favorite));

    return (
        <div className="flex flex-col gap-4">
            {skeletons.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Workflow className="size-6" aria-hidden /></span>
                        <div>
                            <p className="font-medium">Nenhum esqueleto cadastrado</p>
                            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                                Cadastre os seus modelos de redação: as partes do texto (introdução, desenvolvimentos, conclusão…) e o que escrever em cada uma, para planejar mais rápido.
                            </p>
                        </div>
                        <Button onClick={openNew}><Plus className="size-4" /> Criar primeiro esqueleto</Button>
                    </CardContent>
                </Card>
            ) : (
                <>
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-muted-foreground">{skeletons.length} {skeletons.length === 1 ? "esqueleto" : "esqueletos"}</p>
                        <Button size="sm" onClick={openNew} disabled={isBusy}>
                            <Plus className="size-4" /> Novo esqueleto
                        </Button>
                    </div>
                    <div className="flex flex-col gap-3">
                        {sorted.map((item) => (
                            <SkeletonCard
                                key={item.id}
                                item={item}
                                disabled={isBusy}
                                onEdit={() => {
                                    setEditing(item);
                                    setDialogOpen(true);
                                }}
                                onDelete={() => void remove(item)}
                                onDuplicate={() => void duplicate(item)}
                                onToggleFavorite={() => toggleFavorite(item)}
                            />
                        ))}
                    </div>
                </>
            )}

            <SkeletonDialog open={dialogOpen} onOpenChange={setDialogOpen} skeleton={editing} isBusy={isBusy} onSubmit={(input) => void save(input)} />
        </div>
    );
}
