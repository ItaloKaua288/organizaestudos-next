"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EssayCriterionDefinition } from "@/types/essay";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { CRITERIA_PRESETS, formatScore, parseScore } from "./essay-utils";

const MAX_CRITERIA = 10;

type Row = { key: string; name: string; max: string };
let counter = 0;
const toRows = (criteria: EssayCriterionDefinition[]): Row[] => criteria.map((c) => ({ key: `criterion-${++counter}`, name: c.name, max: formatScore(c.max) }));

type CriteriaDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    criteria: EssayCriterionDefinition[];
    isBusy: boolean;
    onSave: (criteria: EssayCriterionDefinition[]) => void;
};

export function CriteriaDialog(props: CriteriaDialogProps) {
    // O formulário reinicia a cada abertura (o conteúdo é remontado).
    return (
        <Dialog open={props.open} onOpenChange={props.onOpenChange}>
            {props.open && <CriteriaForm {...props} />}
        </Dialog>
    );
}

function CriteriaForm({ onOpenChange, criteria, isBusy, onSave }: CriteriaDialogProps) {
    const [rows, setRows] = useState<Row[]>(() => toRows(criteria));

    const update = (key: string, patch: Partial<Row>) => setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    const total = rows.reduce((sum, row) => sum + (Number.isFinite(parseScore(row.max)) ? parseScore(row.max) : 0), 0);

    const submit = () => {
        const parsed: EssayCriterionDefinition[] = [];
        for (const row of rows) {
            const name = row.name.trim();
            const max = parseScore(row.max);
            if (!name) return toast.error("Dê um nome a todos os critérios.");
            if (!Number.isFinite(max) || max < 0.5 || max > 1000) return toast.error(`A nota máxima de "${name}" deve ser de 0,5 a 1000.`);
            parsed.push({ name, max });
        }
        if (parsed.length === 0) return toast.error("Mantenha ao menos um critério.");
        if (new Set(parsed.map((c) => c.name.toLowerCase())).size !== parsed.length) return toast.error("Há critérios com o mesmo nome.");
        onSave(parsed);
    };

    return (
        <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
                <DialogTitle>Critérios de correção</DialogTitle>
                <DialogDescription>
                    Use os critérios da sua banca. Valem para as próximas redações; as que já existem mantêm os critérios com que foram corrigidas.
                </DialogDescription>
            </DialogHeader>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Modelos de critérios">
                {CRITERIA_PRESETS.map((preset) => (
                    <button
                        key={preset.key}
                        type="button"
                        onClick={() => setRows(toRows(preset.criteria))}
                        className="rounded-full bg-foreground/6 px-3 py-1 text-xs font-medium transition-colors hover:bg-foreground/12 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                        {preset.label}
                    </button>
                ))}
            </div>

            <div className="flex flex-col gap-2">
                <div className="grid grid-cols-[1fr_5.5rem_2rem] gap-2 px-0.5 text-xs text-muted-foreground">
                    <span>Critério</span>
                    <span>Nota máx.</span>
                    <span />
                </div>
                {rows.map((row, index) => (
                    <div key={row.key} className="grid grid-cols-[1fr_5.5rem_2rem] items-center gap-2">
                        <Input value={row.name} maxLength={60} placeholder={`Critério ${index + 1}`} aria-label={`Nome do critério ${index + 1}`} onChange={(event) => update(row.key, { name: event.target.value })} />
                        <Input value={row.max} inputMode="decimal" aria-label={`Nota máxima do critério ${index + 1}`} onChange={(event) => update(row.key, { max: event.target.value })} />
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remover ${row.name || `critério ${index + 1}`}`} disabled={rows.length === 1} onClick={() => setRows((prev) => prev.filter((item) => item.key !== row.key))}>
                            <Trash2 className="size-4" />
                        </Button>
                    </div>
                ))}
                <div className="flex items-center justify-between gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={rows.length >= MAX_CRITERIA} onClick={() => setRows((prev) => [...prev, ...toRows([{ name: "", max: 10 }])])}>
                        <Plus className="size-4" /> Adicionar critério
                    </Button>
                    <p className="text-xs text-muted-foreground">
                        Nota máxima total: <span className="font-semibold tabular-nums text-foreground">{formatScore(Math.round(total * 100) / 100)}</span>
                    </p>
                </div>
            </div>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>Cancelar</Button>
                <Button type="button" onClick={submit} disabled={isBusy}>Salvar critérios</Button>
            </DialogFooter>
        </DialogContent>
    );
}
