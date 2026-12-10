"use client";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Info } from "lucide-react";

/** Explica como as datas das revisões se ajustam (antes ficava num parágrafo longo no topo da página). */
export function ReviewRules() {
    return (
        <Popover>
            <PopoverTrigger render={<Button variant="outline" size="sm" />}>
                <Info className="h-4 w-4" /> Como funciona
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80">
                <p className="font-medium">Como as revisões funcionam</p>
                <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted-foreground">
                    <li>Ao concluir um assunto, ele ganha revisões em <strong className="text-foreground">1, 7 e 30 dias</strong>.</li>
                    <li>Ao marcar “Feito”, você avalia como foi e a próxima data se ajusta.</li>
                    <li><strong className="text-foreground">Bom</strong> mantém o padrão (7 e 30 dias).</li>
                    <li><strong className="text-foreground">Muito difícil</strong> traz de volta em 2 e 7 dias.</li>
                    <li><strong className="text-foreground">Fácil</strong> espaça mais.</li>
                    <li>A 3ª revisão se repete com um intervalo que cresce ou encolhe conforme a avaliação. O modo de espaçamento (curto, padrão ou longo) muda o quanto.</li>
                    <li>Assuntos marcados como importantes ou críticos voltam em intervalos menores, e o crítico não é adiado pelo limite diário.</li>
                    <li>O limite diário empurra a revisão para o próximo dia livre.</li>
                </ul>
            </PopoverContent>
        </Popover>
    );
}
