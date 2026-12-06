"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EssaySkeleton, EssaySkeletonInput, SkeletonSection } from "@/types/essaySkeleton";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";

export const MAX_SECTIONS = 10;

/** Pontos de partida (editáveis) para quem não quer começar do zero. */
export const SKELETON_TEMPLATES: { key: string; label: string; sections: SkeletonSection[] }[] = [
    {
        key: "quatro",
        label: "4 parágrafos",
        sections: [
            { title: "Introdução", content: "[Contextualização com repertório] + [apresentação do problema] + [tese]" },
            { title: "Desenvolvimento 1", content: "[Tópico frasal] + [argumento] + [repertório] + [fechamento]" },
            { title: "Desenvolvimento 2", content: "[Tópico frasal com novo aspecto] + [argumento] + [repertório] + [fechamento]" },
            { title: "Conclusão", content: "[Retomada da tese] + [proposta: agente, ação, meio, finalidade e detalhamento]" },
        ],
    },
    {
        key: "tres",
        label: "3 parágrafos",
        sections: [
            { title: "Introdução", content: "[Contextualização] + [tese]" },
            { title: "Desenvolvimento", content: "[Argumento 1] + [argumento 2] + [repertório]" },
            { title: "Conclusão", content: "[Retomada da tese] + [proposta de intervenção]" },
        ],
    },
];

type Row = SkeletonSection & { key: string };
let counter = 0;
const toRows = (sections: SkeletonSection[]): Row[] => sections.map((section) => ({ ...section, key: `section-${++counter}` }));

type SkeletonDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Esqueleto em edição (null = novo). */
    skeleton: EssaySkeleton | null;
    isBusy: boolean;
    onSubmit: (input: EssaySkeletonInput) => void;
};

export function SkeletonDialog(props: SkeletonDialogProps) {
    // O formulário reinicia a cada abertura (o conteúdo é remontado).
    return (
        <Dialog open={props.open} onOpenChange={props.onOpenChange}>
            {props.open && <SkeletonForm {...props} />}
        </Dialog>
    );
}

function SkeletonForm({ onOpenChange, skeleton, isBusy, onSubmit }: SkeletonDialogProps) {
    const [name, setName] = useState(skeleton?.name ?? "");
    const [description, setDescription] = useState(skeleton?.description ?? "");
    const [rows, setRows] = useState<Row[]>(() => toRows(skeleton?.sections ?? SKELETON_TEMPLATES[0].sections));

    const update = (key: string, patch: Partial<SkeletonSection>) => setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    const move = (index: number, delta: -1 | 1) =>
        setRows((prev) => {
            const target = index + delta;
            if (target < 0 || target >= prev.length) return prev;
            const next = [...prev];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });

    const submit = () => {
        if (!name.trim()) return toast.error("Dê um nome ao esqueleto.");
        if (rows.length === 0) return toast.error("Adicione ao menos uma parte.");
        if (rows.some((row) => !row.title.trim())) return toast.error("Todas as partes precisam de um título.");
        onSubmit({
            name: name.trim(),
            description: description.trim(),
            sections: rows.map(({ title, content }) => ({ title: title.trim(), content: content.trim() })),
            favorite: skeleton?.favorite ?? false,
        });
    };

    return (
        <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
                <DialogTitle>{skeleton ? "Editar esqueleto" : "Novo esqueleto"}</DialogTitle>
                <DialogDescription>Monte o seu modelo de redação: as partes do texto e o que escrever em cada uma.</DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="skeleton-name">Nome</Label>
                    <Input id="skeleton-name" value={name} maxLength={100} autoFocus placeholder="Ex.: Meu modelo para temas sociais" onChange={(event) => setName(event.target.value)} />
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="skeleton-description">Descrição (opcional)</Label>
                    <Input id="skeleton-description" value={description} maxLength={300} placeholder="Quando usar este esqueleto" onChange={(event) => setDescription(event.target.value)} />
                </div>

                <fieldset className="flex min-w-0 flex-col gap-3">
                    <legend className="mb-1 flex w-full flex-wrap items-center justify-between gap-2 text-sm font-medium">
                        <span>Partes <span className="font-normal text-muted-foreground">({rows.length}/{MAX_SECTIONS})</span></span>
                        {!skeleton && (
                            <span className="flex flex-wrap items-center gap-1.5 text-xs font-normal text-muted-foreground">
                                Começar com:
                                {SKELETON_TEMPLATES.map((template) => (
                                    <button
                                        key={template.key}
                                        type="button"
                                        onClick={() => setRows(toRows(template.sections))}
                                        className="rounded-full bg-foreground/6 px-2.5 py-1 font-medium text-foreground transition-colors hover:bg-foreground/12 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                                    >
                                        {template.label}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => setRows(toRows([{ title: "", content: "" }]))}
                                    className="rounded-full bg-foreground/6 px-2.5 py-1 font-medium text-foreground transition-colors hover:bg-foreground/12 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                                >
                                    Em branco
                                </button>
                            </span>
                        )}
                    </legend>

                    {rows.map((row, index) => (
                        <div key={row.key} className="flex flex-col gap-2 rounded-xl border p-3">
                            <div className="flex items-center gap-2">
                                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-medium text-primary">{index + 1}</span>
                                <Input value={row.title} maxLength={60} placeholder="Título da parte (ex.: Introdução)" aria-label={`Título da parte ${index + 1}`} onChange={(event) => update(row.key, { title: event.target.value })} />
                                <div className="flex shrink-0 items-center">
                                    <Button type="button" variant="ghost" size="icon-sm" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Subir parte ${index + 1}`}>
                                        <ArrowUp className="size-4" />
                                    </Button>
                                    <Button type="button" variant="ghost" size="icon-sm" disabled={index === rows.length - 1} onClick={() => move(index, 1)} aria-label={`Descer parte ${index + 1}`}>
                                        <ArrowDown className="size-4" />
                                    </Button>
                                    <Button type="button" variant="ghost" size="icon-sm" disabled={rows.length === 1} onClick={() => setRows((prev) => prev.filter((item) => item.key !== row.key))} aria-label={`Remover parte ${index + 1}`} className="hover:text-destructive">
                                        <Trash2 className="size-4" />
                                    </Button>
                                </div>
                            </div>
                            <Textarea
                                value={row.content}
                                maxLength={1500}
                                rows={3}
                                placeholder="O que escrever aqui (use [colchetes] para os espaços a preencher)"
                                aria-label={`Texto da parte ${index + 1}`}
                                onChange={(event) => update(row.key, { content: event.target.value })}
                            />
                        </div>
                    ))}

                    <Button type="button" variant="outline" size="sm" className="self-start" disabled={rows.length >= MAX_SECTIONS} onClick={() => setRows((prev) => [...prev, ...toRows([{ title: "", content: "" }])])}>
                        <Plus className="size-4" /> Adicionar parte
                    </Button>
                </fieldset>
            </div>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>Cancelar</Button>
                <Button type="button" onClick={submit} disabled={isBusy}>{skeleton ? "Salvar alterações" : "Salvar esqueleto"}</Button>
            </DialogFooter>
        </DialogContent>
    );
}
