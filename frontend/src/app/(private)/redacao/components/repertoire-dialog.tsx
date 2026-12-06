"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Repertoire, RepertoireInput, RepertoireType } from "@/types/repertoire";
import { Plus } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { AXIS_PRESETS, MAX_AXES_PER_ITEM, TYPE_META, TYPE_ORDER } from "./repertoire-utils";

type RepertoireDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Item em edição (null = novo). */
    item: Repertoire | null;
    /** Eixos já usados em outros itens, para sugerir junto dos comuns. */
    knownAxes: string[];
    isBusy: boolean;
    onSubmit: (input: RepertoireInput) => void;
};

export function RepertoireDialog(props: RepertoireDialogProps) {
    // O formulário reinicia a cada abertura (o conteúdo é remontado).
    return (
        <Dialog open={props.open} onOpenChange={props.onOpenChange}>
            {props.open && <RepertoireForm {...props} />}
        </Dialog>
    );
}

function RepertoireForm({ onOpenChange, item, knownAxes, isBusy, onSubmit }: RepertoireDialogProps) {
    const [type, setType] = useState<RepertoireType>(item?.type ?? "CITACAO");
    const [title, setTitle] = useState(item?.title ?? "");
    const [source, setSource] = useState(item?.source ?? "");
    const [content, setContent] = useState(item?.content ?? "");
    const [usage, setUsage] = useState(item?.usage ?? "");
    const [axes, setAxes] = useState<string[]>(item?.axes ?? []);
    const [customAxis, setCustomAxis] = useState("");

    const hasAxis = (name: string) => axes.some((axis) => axis.toLowerCase() === name.toLowerCase());
    const toggleAxis = (name: string) => {
        if (hasAxis(name)) return setAxes((prev) => prev.filter((axis) => axis.toLowerCase() !== name.toLowerCase()));
        if (axes.length >= MAX_AXES_PER_ITEM) return toast.error(`Use no máximo ${MAX_AXES_PER_ITEM} eixos.`);
        setAxes((prev) => [...prev, name]);
    };
    const addCustomAxis = () => {
        const name = customAxis.trim().replace(/\s+/g, " ");
        if (!name) return;
        if (!hasAxis(name)) toggleAxis(name);
        setCustomAxis("");
    };

    const options = [...AXIS_PRESETS];
    for (const name of [...knownAxes, ...axes]) if (!options.some((option) => option.toLowerCase() === name.toLowerCase())) options.push(name);

    const submit = () => {
        if (!title.trim()) return toast.error("Informe o título do repertório.");
        onSubmit({ type, title: title.trim(), source: source.trim(), content: content.trim(), usage: usage.trim(), axes, favorite: item?.favorite ?? false });
    };

    return (
        <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
                <DialogTitle>{item ? "Editar repertório" : "Novo repertório"}</DialogTitle>
                <DialogDescription>Guarde uma citação, obra, dado ou fato para usar nas suas redações.</DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-4">
                <fieldset className="flex min-w-0 flex-col gap-2">
                    <legend className="mb-1 text-sm font-medium">Tipo</legend>
                    <div className="flex flex-wrap gap-1.5">
                        {TYPE_ORDER.map((key) => {
                            const meta = TYPE_META[key];
                            const Icon = meta.icon;
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    aria-pressed={type === key}
                                    title={meta.hint}
                                    onClick={() => setType(key)}
                                    className={cn(
                                        "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                                        type === key ? "bg-primary text-primary-foreground" : "bg-foreground/6 text-muted-foreground hover:bg-foreground/12 hover:text-foreground"
                                    )}
                                >
                                    <Icon className="size-3.5" aria-hidden /> {meta.label}
                                </button>
                            );
                        })}
                    </div>
                </fieldset>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="rep-title">Título</Label>
                    <Input id="rep-title" value={title} maxLength={150} autoFocus placeholder="Ex.: Modernidade líquida" onChange={(event) => setTitle(event.target.value)} />
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="rep-source">Fonte (autor, obra, ano ou instituição)</Label>
                    <Input id="rep-source" value={source} maxLength={150} placeholder="Ex.: Zygmunt Bauman, 2001" onChange={(event) => setSource(event.target.value)} />
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="rep-content">Conteúdo (a citação, o resumo ou o dado)</Label>
                    <Textarea id="rep-content" value={content} maxLength={1500} rows={4} placeholder="Escreva como pretende citar ou resumir." onChange={(event) => setContent(event.target.value)} />
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="rep-usage">Como usar (opcional)</Label>
                    <Textarea id="rep-usage" value={usage} maxLength={800} rows={3} placeholder="Em que tipo de tema ou argumento funciona e como conectar ao problema." onChange={(event) => setUsage(event.target.value)} />
                </div>

                <fieldset className="flex min-w-0 flex-col gap-2">
                    <legend className="mb-1 text-sm font-medium">
                        Eixos temáticos <span className="font-normal text-muted-foreground">({axes.length}/{MAX_AXES_PER_ITEM})</span>
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                        {options.map((name) => (
                            <button
                                key={name}
                                type="button"
                                aria-pressed={hasAxis(name)}
                                onClick={() => toggleAxis(name)}
                                className={cn(
                                    "rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                                    hasAxis(name) ? "bg-primary/20 text-primary" : "bg-foreground/6 text-muted-foreground hover:bg-foreground/12 hover:text-foreground"
                                )}
                            >
                                {name}
                            </button>
                        ))}
                    </div>
                    <div className="flex gap-2">
                        <Input
                            value={customAxis}
                            maxLength={40}
                            placeholder="Outro eixo…"
                            aria-label="Adicionar outro eixo"
                            onChange={(event) => setCustomAxis(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                    event.preventDefault();
                                    addCustomAxis();
                                }
                            }}
                        />
                        <Button type="button" variant="outline" onClick={addCustomAxis} disabled={customAxis.trim() === ""}>
                            <Plus className="size-4" /> Adicionar
                        </Button>
                    </div>
                </fieldset>
            </div>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>Cancelar</Button>
                <Button type="button" onClick={submit} disabled={isBusy}>{item ? "Salvar alterações" : "Salvar repertório"}</Button>
            </DialogFooter>
        </DialogContent>
    );
}
