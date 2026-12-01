"use client";

import { useLocalSetting } from "@/app/(private)/desempenho/components/local-setting";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Check, Copy, RotateCcw } from "lucide-react";
import { useMemo } from "react";
import toast from "react-hot-toast";

// ---------------------------------------------------------------- Estrutura

const STRUCTURE = [
    {
        title: "Introdução",
        lines: 5,
        goal: "Situar o leitor e apresentar a sua posição.",
        steps: ["Contextualize o tema com um repertório (fato, dado, citação ou obra).", "Apresente o problema, delimitando o recorte do tema.", "Termine com a tese: sua posição e, se quiser, os dois argumentos que vai desenvolver."],
    },
    {
        title: "Desenvolvimento 1",
        lines: 9,
        goal: "Defender o primeiro argumento da tese.",
        steps: ["Tópico frasal: a ideia central do parágrafo.", "Argumento explicado (causa, consequência, comparação…).", "Repertório que sustente o argumento, ligado ao tema.", "Fechamento que retoma a ideia e liga ao parágrafo seguinte."],
    },
    {
        title: "Desenvolvimento 2",
        lines: 9,
        goal: "Defender o segundo argumento, com um novo aspecto.",
        steps: ["Mude o enfoque (ex.: causas × consequências, social × econômico).", "Mesmo caminho do anterior: tópico frasal, argumento, repertório, fechamento."],
    },
    {
        title: "Conclusão",
        lines: 7,
        goal: "Retomar a tese e propor a solução.",
        steps: ["Retome a tese com outras palavras, sem repetir a introdução.", "Escreva a proposta de intervenção completa (veja o montador abaixo).", "Se couber, feche com uma frase que amarre o repertório da introdução."],
    },
];

const CONNECTORS: { group: string; items: string[] }[] = [
    { group: "Adição", items: ["além disso", "ademais", "outrossim", "somado a isso", "bem como"] },
    { group: "Oposição", items: ["contudo", "entretanto", "todavia", "no entanto", "porém"] },
    { group: "Causa", items: ["visto que", "uma vez que", "haja vista", "porquanto", "devido a"] },
    { group: "Consequência", items: ["de modo que", "por conseguinte", "consequentemente", "logo", "desse modo"] },
    { group: "Exemplo", items: ["por exemplo", "a saber", "como evidencia", "como ilustra", "tal como"] },
    { group: "Conclusão", items: ["portanto", "em suma", "diante do exposto", "dessa forma", "assim"] },
];

// ---------------------------------------------------------------- Proposta de intervenção

const PROPOSAL_FIELDS = [
    { key: "agente", label: "Agente", question: "Quem vai agir?", example: "O Ministério da Educação", rows: 1 },
    { key: "acao", label: "Ação", question: "O que fazer? (comece com um verbo no infinitivo)", example: "incluir educação digital no currículo escolar", rows: 2 },
    { key: "meio", label: "Meio", question: "Como? De que forma?", example: "por meio de oficinas e da formação de professores", rows: 2 },
    { key: "finalidade", label: "Finalidade", question: "Para quê? Que efeito se espera?", example: "formar cidadãos capazes de checar informações", rows: 2 },
    { key: "detalhamento", label: "Detalhamento", question: "Detalhe um dos elementos (exemplo, prazo, forma de execução)", example: "As oficinas ocorrerão semanalmente, com material gratuito.", rows: 2 },
] as const;

type ProposalKey = (typeof PROPOSAL_FIELDS)[number]["key"];
type Proposal = Record<ProposalKey, string>;
const EMPTY_PROPOSAL: Proposal = { agente: "", acao: "", meio: "", finalidade: "", detalhamento: "" };

const parseJson = <T,>(raw: string, fallback: T): T => {
    try {
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
};

const strip = (text: string) => text.trim().replace(/[.,;\s]+$/, "");
const lowerFirst = (text: string) => (text ? text[0].toLowerCase() + text.slice(1) : text);

function composeProposal(p: Proposal) {
    const parts = [
        strip(p.agente),
        p.acao.trim() && `deve ${lowerFirst(strip(p.acao))}`,
    ].filter(Boolean);
    let sentence = parts.join(" ");
    if (p.meio.trim()) sentence += `${sentence ? ", " : ""}${lowerFirst(strip(p.meio))}`;
    if (p.finalidade.trim()) sentence += `${sentence ? ", " : ""}a fim de ${lowerFirst(strip(p.finalidade))}`;
    if (sentence) sentence += ".";
    const detail = p.detalhamento.trim();
    return [sentence, detail && (/[.!?]$/.test(detail) ? detail : `${detail}.`)].filter(Boolean).join(" ");
}

// ---------------------------------------------------------------- Checklist

const CHECKLIST: { group: string; items: { id: string; text: string }[] }[] = [
    {
        group: "Tema e tese",
        items: [
            { id: "tema-1", text: "Respondi ao tema proposto, sem fugir nem tangenciar." },
            { id: "tema-2", text: "A tese está clara na introdução." },
            { id: "tema-3", text: "Delimitei o recorte do tema (não escrevi sobre o assunto em geral)." },
        ],
    },
    {
        group: "Estrutura",
        items: [
            { id: "est-1", text: "Tenho introdução, desenvolvimento e conclusão (ou a estrutura que a banca pede)." },
            { id: "est-2", text: "Os parágrafos têm tamanhos equilibrados." },
            { id: "est-3", text: "Respeitei o mínimo e o máximo de linhas." },
        ],
    },
    {
        group: "Argumentação",
        items: [
            { id: "arg-1", text: "Cada desenvolvimento tem tópico frasal, argumento e fundamentação." },
            { id: "arg-2", text: "Usei repertório pertinente e ligado ao tema (não só citado)." },
            { id: "arg-3", text: "Não copiei trechos dos textos de apoio." },
            { id: "arg-4", text: "Evitei generalizações e afirmações sem justificativa." },
        ],
    },
    {
        group: "Coesão",
        items: [
            { id: "coe-1", text: "Usei conectivos entre os parágrafos e dentro deles." },
            { id: "coe-2", text: "Evitei repetir palavras (retomei com pronomes e sinônimos)." },
            { id: "coe-3", text: "As ideias progridem, sem contradição." },
        ],
    },
    {
        group: "Norma culta",
        items: [
            { id: "nor-1", text: "Conferi concordância verbal e nominal." },
            { id: "nor-2", text: "Conferi regência e crase." },
            { id: "nor-3", text: "Conferi pontuação, ortografia e acentuação." },
            { id: "nor-4", text: "O registro é formal, sem gírias nem marcas de oralidade." },
        ],
    },
    {
        group: "Proposta de intervenção",
        items: [
            { id: "pro-1", text: "Tem agente, ação, meio, finalidade e detalhamento." },
            { id: "pro-2", text: "Resolve o problema que discuti no texto." },
            { id: "pro-3", text: "Respeita os direitos humanos (se a banca exigir)." },
        ],
    },
    {
        group: "Forma",
        items: [
            { id: "for-1", text: "Reli o texto inteiro antes de entregar." },
            { id: "for-2", text: "Letra legível e poucas rasuras." },
            { id: "for-3", text: "Conferi se a banca pede título ou identificação." },
        ],
    },
];

const TOTAL_ITEMS = CHECKLIST.reduce((sum, group) => sum + group.items.length, 0);

async function copy(text: string, message = "Copiado!") {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(message);
    } catch {
        toast.error("Não foi possível copiar.");
    }
}

/** Roteiro de planejamento: modelo de estrutura, conectivos, montador da proposta de intervenção e checklist. */
export function EssayRoteiro() {
    const [proposalRaw, setProposalRaw] = useLocalSetting("redacao-proposta");
    const [checkedRaw, setCheckedRaw] = useLocalSetting("redacao-checklist");

    const proposal = useMemo<Proposal>(() => ({ ...EMPTY_PROPOSAL, ...parseJson<Partial<Proposal>>(proposalRaw, {}) }), [proposalRaw]);
    const checked = useMemo(() => new Set(parseJson<string[]>(checkedRaw, [])), [checkedRaw]);
    const composed = composeProposal(proposal);
    const filledCount = PROPOSAL_FIELDS.filter((field) => proposal[field.key].trim() !== "").length;
    const doneCount = CHECKLIST.reduce((sum, group) => sum + group.items.filter((item) => checked.has(item.id)).length, 0);

    const setField = (key: ProposalKey, value: string) => setProposalRaw(JSON.stringify({ ...proposal, [key]: value }));
    const toggle = (id: string) => {
        const next = new Set(checked);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setCheckedRaw(next.size === 0 ? "" : JSON.stringify([...next]));
    };

    return (
        <div className="flex flex-col gap-4">
            <Card>
                <CardHeader>
                    <CardTitle>Estrutura do texto</CardTitle>
                    <CardDescription>Um modelo em 4 parágrafos. As linhas são uma sugestão para 30 linhas; ajuste ao limite da sua banca.</CardDescription>
                </CardHeader>
                <CardContent>
                    <ol className="grid gap-3 md:grid-cols-2">
                        {STRUCTURE.map((part, index) => (
                            <li key={part.title} className="flex flex-col gap-2 rounded-xl bg-foreground/5 p-3.5">
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                                        <span className="flex size-5 items-center justify-center rounded-full bg-primary/15 text-xs text-primary">{index + 1}</span>
                                        {part.title}
                                    </h3>
                                    <span className="text-xs tabular-nums text-muted-foreground">~{part.lines} linhas</span>
                                </div>
                                <p className="text-xs text-muted-foreground">{part.goal}</p>
                                <ul className="flex list-disc flex-col gap-1 pl-4 text-sm marker:text-muted-foreground">
                                    {part.steps.map((step) => (
                                        <li key={step}>{step}</li>
                                    ))}
                                </ul>
                            </li>
                        ))}
                    </ol>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Conectivos por função</CardTitle>
                    <CardDescription>Toque para copiar. Varie os conectivos para não repetir.</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2">
                    {CONNECTORS.map((entry) => (
                        <div key={entry.group}>
                            <p className="mb-1.5 text-xs font-medium text-muted-foreground">{entry.group}</p>
                            <div className="flex flex-wrap gap-1.5">
                                {entry.items.map((item) => (
                                    <button
                                        key={item}
                                        type="button"
                                        onClick={() => void copy(item, `"${item}" copiado!`)}
                                        className="rounded-full bg-foreground/6 px-2.5 py-1 text-xs transition-colors hover:bg-foreground/12 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                                    >
                                        {item}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <CardTitle>Montador da proposta de intervenção</CardTitle>
                            <CardDescription>Preencha os 5 elementos e o texto é montado ao lado. O rascunho fica salvo neste navegador.</CardDescription>
                        </div>
                        <span className="text-xs tabular-nums text-muted-foreground">{filledCount} de {PROPOSAL_FIELDS.length} elementos</span>
                    </div>
                </CardHeader>
                <CardContent className="grid gap-4 lg:grid-cols-2">
                    <div className="flex flex-col gap-3">
                        {PROPOSAL_FIELDS.map((field) => (
                            <label key={field.key} className="flex flex-col gap-1">
                                <span className="text-sm font-medium">
                                    {field.label} <span className="text-xs font-normal text-muted-foreground">· {field.question}</span>
                                </span>
                                <Textarea
                                    value={proposal[field.key]}
                                    rows={field.rows}
                                    maxLength={300}
                                    placeholder={`Ex.: ${field.example}`}
                                    className="min-h-0"
                                    onChange={(event) => setField(field.key, event.target.value)}
                                />
                            </label>
                        ))}
                    </div>
                    <div className="flex flex-col gap-2">
                        <p className="text-sm font-medium">Texto montado</p>
                        <div className={cn("min-h-32 flex-1 rounded-xl border p-3.5 text-sm leading-relaxed", composed ? "bg-foreground/5" : "border-dashed text-muted-foreground")}>
                            {composed || "Preencha os campos para ver a proposta aqui."}
                        </div>
                        <p className="text-xs text-muted-foreground">É só um ponto de partida: reescreva com suas palavras e confira a concordância.</p>
                        <div className="flex flex-wrap gap-2">
                            <Button type="button" size="sm" disabled={!composed} onClick={() => void copy(composed, "Proposta copiada!")}>
                                <Copy className="size-4" /> Copiar
                            </Button>
                            <Button type="button" size="sm" variant="outline" disabled={filledCount === 0} onClick={() => setProposalRaw("")}>
                                <RotateCcw className="size-4" /> Limpar
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <CardTitle>Checklist antes de entregar</CardTitle>
                            <CardDescription>Confira cada item na revisão final. Alguns itens variam por banca (título, linhas, direitos humanos).</CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className={cn("text-sm font-semibold tabular-nums", doneCount === TOTAL_ITEMS && "text-emerald-600 dark:text-emerald-400")}>{doneCount}/{TOTAL_ITEMS}</span>
                            <Button type="button" size="sm" variant="outline" disabled={doneCount === 0} onClick={() => setCheckedRaw("")}>
                                <RotateCcw className="size-4" /> Reiniciar
                            </Button>
                        </div>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/10" role="img" aria-label={`${doneCount} de ${TOTAL_ITEMS} itens conferidos`}>
                        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round((doneCount / TOTAL_ITEMS) * 10000) / 100}%` }} />
                    </div>
                </CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-2">
                    {CHECKLIST.map((group) => (
                        <fieldset key={group.group} className="flex flex-col gap-1">
                            <legend className="mb-1 text-sm font-semibold">{group.group}</legend>
                            {group.items.map((item) => {
                                const isChecked = checked.has(item.id);
                                return (
                                    <label key={item.id} className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-foreground/6 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
                                        <input type="checkbox" checked={isChecked} onChange={() => toggle(item.id)} className="peer sr-only" />
                                        <span aria-hidden className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border transition-colors", isChecked ? "border-primary bg-primary text-primary-foreground" : "border-foreground/30")}>
                                            {isChecked && <Check className="size-3" strokeWidth={3} />}
                                        </span>
                                        <span className={cn(isChecked && "text-muted-foreground line-through decoration-foreground/30")}>{item.text}</span>
                                    </label>
                                );
                            })}
                        </fieldset>
                    ))}
                </CardContent>
            </Card>
        </div>
    );
}
