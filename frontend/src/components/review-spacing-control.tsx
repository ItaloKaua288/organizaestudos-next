"use client";

import { updateProfileReviewSpacingAction } from "@/actions/profiles.actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { recurringIntervals, REVIEW_SPACINGS } from "@/lib/review-interval";
import { cn } from "@/lib/utils";
import type { ReviewSpacing } from "@/types/profile";
import { CalendarRange } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";

const TOAST_ID = "review-spacing";

const labelOf = (value: ReviewSpacing) => REVIEW_SPACINGS.find((item) => item.value === value)?.label ?? "Padrão";

/** Dias da próxima 3ª revisão para quem tem intervalo de 30 dias hoje, em cada avaliação. */
const preview = (value: ReviewSpacing) => {
    const days = recurringIntervals(30, value);
    return `Difícil ${days.DIFICIL} d · Bom ${days.BOM} d · Fácil ${days.FACIL} d`;
};

/** Botão + janela para escolher o quanto a 3ª revisão (que se repete) se espaça: curto, padrão ou longo. */
export function ReviewSpacingControl({ profileId, spacing }: { profileId: string; spacing: ReviewSpacing }) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [value, setValue] = useState<ReviewSpacing>(spacing);
    const [isBusy, setIsBusy] = useState(false);

    const handleOpenChange = (next: boolean) => {
        if (isBusy) return;
        if (next) setValue(spacing);
        setOpen(next);
    };

    const save = async () => {
        if (isBusy) return;
        if (value === spacing) {
            setOpen(false);
            return;
        }
        setIsBusy(true);
        toast.loading("Salvando espaçamento...", { id: TOAST_ID });

        try {
            const result = await updateProfileReviewSpacingAction(profileId, value);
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

                    <DialogFooter>
                        <Button type="button" onClick={() => void save()} disabled={isBusy}>
                            Salvar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
