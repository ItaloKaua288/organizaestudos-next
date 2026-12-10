"use client";

import { updateProfileReviewSpacingAction } from "@/actions/profiles.actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { recurringIntervals, REVIEW_SPACINGS, validateCustomIntervals } from "@/lib/review-interval";
import { cn } from "@/lib/utils";
import type { CustomIntervals, ReviewSpacing } from "@/types/profile";
import { CalendarRange } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";

const TOAST_ID = "review-spacing";

const toText = (values: CustomIntervals) => ({
    ERROU: String(values.ERROU),
    DIFICIL: String(values.DIFICIL),
    BOM: String(values.BOM),
    FACIL: String(values.FACIL),
});

const sameIntervals = (a: CustomIntervals | null, b: CustomIntervals) =>
    !!a && a.ERROU === b.ERROU && a.DIFICIL === b.DIFICIL && a.BOM === b.BOM && a.FACIL === b.FACIL;

const labelOf = (value: ReviewSpacing) => REVIEW_SPACINGS.find((item) => item.value === value)?.label ?? "Padrão";

/** Dias da próxima 3ª revisão para quem tem intervalo de 30 dias hoje, em cada avaliação. */
const RATINGS: { key: keyof CustomIntervals; label: string }[] = [
    { key: "ERROU", label: "Muito difícil" },
    { key: "DIFICIL", label: "Difícil" },
    { key: "BOM", label: "Bom" },
    { key: "FACIL", label: "Fácil" },
];

// Ponto de partida do modo personalizado: os valores do modo padrão para 30 dias.
const DEFAULT_CUSTOM: CustomIntervals = recurringIntervals(30, "padrao");

const preview = (value: ReviewSpacing) => {
    if (value === "personalizado") return "Os dias de cada avaliação são fixos";
    const days = recurringIntervals(30, value);
    return `Difícil ${days.DIFICIL} d · Bom ${days.BOM} d · Fácil ${days.FACIL} d`;
};

/** Botão + janela para escolher o quanto a 3ª revisão (que se repete) se espaça: curto, padrão ou longo. */
export function ReviewSpacingControl({
    profileId,
    spacing,
    custom,
    boost,
}: {
    profileId: string;
    spacing: ReviewSpacing;
    custom: CustomIntervals | null;
    boost: boolean;
}) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [value, setValue] = useState<ReviewSpacing>(spacing);
    const [days, setDays] = useState<Record<keyof CustomIntervals, string>>(() => toText(custom ?? DEFAULT_CUSTOM));
    const [boostValue, setBoostValue] = useState(boost);
    const [isBusy, setIsBusy] = useState(false);

    const customValues = {
        ERROU: Number(days.ERROU),
        DIFICIL: Number(days.DIFICIL),
        BOM: Number(days.BOM),
        FACIL: Number(days.FACIL),
    };
    const customError = value === "personalizado" ? validateCustomIntervals(customValues) : null;

    const handleOpenChange = (next: boolean) => {
        if (isBusy) return;
        if (next) {
            setValue(spacing);
            setBoostValue(boost);
            setDays(toText(custom ?? DEFAULT_CUSTOM));
        }
        setOpen(next);
    };

    const save = async () => {
        if (isBusy) return;
        if (customError) return;
        if (value === spacing && boostValue === boost && (value !== "personalizado" || sameIntervals(custom, customValues))) {
            setOpen(false);
            return;
        }
        setIsBusy(true);
        toast.loading("Salvando espaçamento...", { id: TOAST_ID });

        try {
            const result = await updateProfileReviewSpacingAction(profileId, value, value === "personalizado" ? customValues : undefined, boostValue);
            if (!result.success) {
                toast.error(result.message, { id: TOAST_ID });
                return;
            }
            toast.success(result.message, { id: TOAST_ID });
            setOpen(false);
            router.refresh();
        } catch {
            toast.error("Erro ao salvar o espaçamento.", { id: TOAST_ID });
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <>
            <Button variant="outline" size="sm" onClick={() => handleOpenChange(true)} aria-haspopup="dialog">
                <CalendarRange data-icon="inline-start" />
                Espaçamento: {labelOf(spacing)}
            </Button>

            <Dialog open={open} onOpenChange={handleOpenChange}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Espaçamento da 3ª revisão</DialogTitle>
                        <DialogDescription>
                            Define o quanto os intervalos da 3ª revisão crescem ou encolhem a cada avaliação, no perfil ativo. Vale daqui para frente: as datas já agendadas não mudam.
                        </DialogDescription>
                    </DialogHeader>

                    <div role="radiogroup" aria-label="Modo de espaçamento" className="flex flex-col gap-2">
                        {REVIEW_SPACINGS.map((option) => {
                            const active = value === option.value;
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    disabled={isBusy}
                                    onClick={() => setValue(option.value)}
                                    className={cn(
                                        "flex cursor-pointer flex-col gap-0.5 rounded-xl border px-3.5 py-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                                        active ? "border-primary bg-primary/10" : "border-border hover:bg-foreground/5"
                                    )}
                                >
                                    <span className="font-medium">{option.label}</span>
                                    <span className="text-sm text-muted-foreground">{option.description}</span>
                                    <span className="text-xs text-muted-foreground tabular-nums">Com 30 dias de intervalo: {preview(option.value)}</span>
                                </button>
                            );
                        })}
                    </div>

                    {value === "personalizado" && (
                        <div className="flex flex-col gap-2">
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                {RATINGS.map(({ key, label }) => (
                                    <label key={key} className="flex flex-col gap-1 text-xs text-muted-foreground">
                                        {label}
                                        <Input
                                            type="number"
                                            inputMode="numeric"
                                            min={1}
                                            max={60}
                                            step={1}
                                            value={days[key]}
                                            onChange={(event) => setDays((current) => ({ ...current, [key]: event.target.value }))}
                                            disabled={isBusy}
                                            aria-invalid={customError !== null}
                                            aria-label={`Dias para ${label}`}
                                        />
                                    </label>
                                ))}
                            </div>
                            <p className={cn("text-xs", customError ? "text-destructive" : "text-muted-foreground")}>
                                {customError ?? "Dias até a próxima 3ª revisão em cada avaliação (de 1 a 60, sempre crescentes)."}
                            </p>
                        </div>
                    )}

                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border px-3.5 py-3">
                        <input
                            type="checkbox"
                            checked={boostValue}
                            disabled={isBusy}
                            onChange={(event) => setBoostValue(event.target.checked)}
                            className="mt-1 size-4 shrink-0 accent-primary"
                        />
                        <span className="flex flex-col gap-0.5">
                            <span className="font-medium">Assuntos prioritários voltam mais cedo</span>
                            <span className="text-sm text-muted-foreground">
                                Importante usa 80% do intervalo e Crítico usa 60%. Não vale no modo personalizado, onde os dias são os que você definiu.
                            </span>
                        </span>
                    </label>

                    <DialogFooter>
                        <Button type="button" onClick={() => void save()} disabled={isBusy || customError !== null}>
                            Salvar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
