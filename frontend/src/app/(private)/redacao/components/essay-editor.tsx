"use client";

import { useEditor, useEditorState, EditorContent, Mark } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, Undo, Redo, FileDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { paperFont } from "@/lib/fonts";

// Folha A4 (210 × 297 mm) em pixels CSS (96 por polegada). Fixa em qualquer tela.
const PAGE_W = 794;
const PAGE_H = 1123;
const LINE = 30; // pauta de ~8 mm
const FONT = 17; // tamanho padrão da letra
const DROP = 4; // desce o texto para ele assentar sobre a pauta
const TEXT_W = 668; // largura da linha escrita (~177 mm)
const INDENT = 48; // recuo de parágrafo (~1,25 cm)
// Tamanhos que cabem na pauta.
const SIZES = [12, 14, 16, 18, 20, 24];

const FontSize = Mark.create({
    name: "fontSize",
    addAttributes: () => ({
        size: {
            default: null,
            parseHTML: (el) => parseInt(el.style.fontSize, 10),
            renderHTML: ({ size }) => ({ style: `font-size: ${size}px` }),
        },
    }),
    parseHTML: () => [{ tag: "span[style]", getAttrs: (el) => (SIZES.includes(parseInt(el.style.fontSize, 10)) ? null : false) }],
    renderHTML: ({ HTMLAttributes }) => ["span", HTMLAttributes, 0],
});

export const textToHtml = (text: string) =>
    text.split(/\n+/).map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`).join("");

const COLORS = [
    { name: "amarelo", value: "#fef08a" },
    { name: "verde", value: "#bbf7d0" },
    { name: "rosa", value: "#fbcfe8" },
];

const Highlight = Mark.create({
    name: "highlight",
    addAttributes: () => ({
        color: {
            default: COLORS[0].value,
            parseHTML: (el) => COLORS.find((c) => c.name === el.getAttribute("data-color"))?.value ?? COLORS[0].value,
            renderHTML: ({ color }) => ({
                "data-color": COLORS.find((c) => c.value === color)?.name,
                style: `background-color: ${color}; color: inherit`,
            }),
        },
    }),
    parseHTML: () => [{ tag: "mark" }],
    renderHTML: ({ HTMLAttributes }) => ["mark", HTMLAttributes, 0],
});

type Props = {
    html: string;
    /** Título usado no PDF. */
    title: string;
    onChange?: (html: string, text: string) => void;
    onLines?: (lines: number) => void;
    /** Quantidade de linhas da folha. */
    limit?: number;
    onLimit?: (limit: number) => void;
};

/** Folha pautada de redação. Sem onChange, é somente leitura. */
export function EssayEditor({ html, title, onChange, onLines, limit = 30, onLimit }: Props) {
    const sheet = useRef<HTMLDivElement>(null);
    const [lines, setLines] = useState(0);
    const editor = useEditor({
        extensions: [StarterKit.configure({ heading: false, codeBlock: false, code: false, link: false }), FontSize, Highlight],
        content: html,
        editable: !!onChange,
        immediatelyRender: false,
        editorProps: { attributes: { lang: "pt-BR", spellcheck: "true", "aria-label": "Texto da redação" } },
        onUpdate: ({ editor }) => onChange?.(editor.isEmpty ? "" : editor.getHTML(), editor.getText({ blockSeparator: "\n\n" })),
    });
    const active = useEditorState({
        editor,
        selector: ({ editor }) =>
            ["bold", "italic", "underline", "strike", "bulletList", "orderedList"].filter((mark) => editor?.isActive(mark)).join(),
    });

    const size: number | "" = useEditorState({ editor, selector: ({ editor }) => editor?.getAttributes("fontSize").size ?? "" }) ?? "";

    useEffect(() => {
        const el = sheet.current;
        if (!el || !editor) return;
        const observer = new ResizeObserver(() => {
            const count = editor.isEmpty ? 0 : Math.round(el.offsetHeight / LINE);
            setLines(count);
            onLines?.(count);
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, [editor, onLines]);

    const run = () => editor!.chain().focus();
    const tools = [
        { label: "Desfazer (Ctrl+Z)", icon: Undo, action: () => run().undo().run() },
        { label: "Refazer (Ctrl+Y)", icon: Redo, action: () => run().redo().run() },
        { label: "Negrito (Ctrl+B)", icon: Bold, mark: "bold", action: () => run().toggleBold().run() },
        { label: "Itálico (Ctrl+I)", icon: Italic, mark: "italic", action: () => run().toggleItalic().run() },
        { label: "Sublinhado (Ctrl+U)", icon: Underline, mark: "underline", action: () => run().toggleUnderline().run() },
        { label: "Tachado", icon: Strikethrough, mark: "strike", action: () => run().toggleStrike().run() },
        { label: "Lista", icon: List, mark: "bulletList", action: () => run().toggleBulletList().run() },
        { label: "Lista numerada", icon: ListOrdered, mark: "orderedList", action: () => run().toggleOrderedList().run() },
    ];
    // Abre a impressão do navegador, onde se escolhe "Salvar como PDF".
    const exportPdf = () => {
        const page = window.open("", "_blank");
        if (!page || !editor) return;
        // A janela de impressão precisa receber a mesma fonte usada na tela.
        const faces = Array.from(document.styleSheets).flatMap((styles) => {
            try {
                return Array.from(styles.cssRules)
                    .filter((rule) => rule instanceof CSSFontFaceRule && rule.cssText.includes("Tinos"))
                    .map((rule) => rule.cssText.replace(/url\("?([^")]+)"?\)/g, (_, url) => `url("${new URL(url, styles.href ?? location.href)}")`));
            } catch {
                return [];
            }
        }).join("");
        // Mesma largura, letra e altura de linha da tela: o PDF quebra as linhas nos mesmos pontos.
        const css = `${faces}@page{size:A4;margin:96px 56px 48px 69px}body{margin:0;width:${TEXT_W}px;font:${FONT}px/${LINE}px ${paperFont.style.fontFamily};font-variant-ligatures:none;overflow-wrap:break-word}h1{margin:0;font-size:${FONT}px;line-height:${LINE}px;text-align:center}p{margin:0;min-height:${LINE}px;text-indent:${INDENT}px;white-space:pre-wrap}ul,ol{margin:0;padding-left:32px}li p{text-indent:0}span[style*="font-size"]{line-height:0}mark{-webkit-print-color-adjust:exact;print-color-adjust:exact}`;
        page.document.write(`<!doctype html><meta charset="utf-8"><style>${css}</style><h1></h1>${editor.getHTML()}`);
        page.document.title = title || "Redação";
        page.document.querySelector("h1")!.textContent = title;
        page.document.close();
        void page.document.body.offsetHeight; // força o layout, que pede a fonte
        void page.document.fonts.ready.then(() => {
            page.focus();
            page.print();
        });
    };

    const rows = Math.max(limit, lines);

    return (
        <div className="flex w-max min-w-full flex-col gap-3">
            {!onChange && (
                <button type="button" onClick={exportPdf} className="flex items-center gap-2 self-end rounded-lg border px-3 py-1.5 text-sm hover:bg-foreground/10">
                    <FileDown className="size-4" /> Baixar PDF
                </button>
            )}
            {onChange && editor && (
                <div className="sticky top-0 left-0 z-10 flex w-[100cqw] justify-center">
                <div role="toolbar" aria-label="Formatação" className="flex flex-wrap justify-center gap-1 rounded-xl border bg-popover p-1 shadow-sm">
                    <select aria-label="Tamanho da letra" title="Tamanho da letra" value={size} className="rounded-lg bg-popover px-2 text-sm"
                        onChange={(event) => {
                            const value = Number(event.target.value);
                            if (value) run().setMark("fontSize", { size: value }).run();
                            else run().unsetMark("fontSize").run();
                        }}>
                        <option value="">Padrão</option>
                        {SIZES.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                    <label className="flex items-center gap-1.5 px-2 text-sm">
                        Linhas
                        <input type="number" min={5} max={100} defaultValue={limit} className="w-14 rounded-md border bg-transparent px-1.5 py-0.5 tabular-nums"
                            onChange={(event) => {
                                const value = Number(event.target.value);
                                if (Number.isInteger(value) && value >= 5 && value <= 100) onLimit?.(value);
                            }}
                            onBlur={(event) => (event.target.value = String(limit))} />
                    </label>
                    {tools.map(({ label, icon: Icon, mark, action }) => (
                        <button key={label} type="button" title={label} aria-label={label} onClick={action}
                            aria-pressed={mark ? !!active?.split(",").includes(mark) : undefined}
                            className="rounded-lg p-2 hover:bg-foreground/10 aria-pressed:bg-foreground/15">
                            <Icon className="size-4" />
                        </button>
                    ))}
                    <button type="button" title="Baixar PDF" aria-label="Baixar PDF" onClick={exportPdf} className="rounded-lg p-2 hover:bg-foreground/10">
                        <FileDown className="size-4" />
                    </button>
                    <div role="group" aria-label="Grifar" className="flex items-center gap-1 px-1">
                        {COLORS.map((color) => (
                            <button key={color.name} type="button" title={`Grifar de ${color.name} (clique de novo para tirar)`} aria-label={`Grifar de ${color.name}`}
                                onClick={() => run().toggleMark("highlight", { color: color.value }).run()}
                                className="size-6 rounded-full border border-slate-400" style={{ backgroundColor: color.value }} />
                        ))}
                    </div>
                </div>
                </div>
            )}
            {/* Tamanho fixo de A4: em telas menores a folha rola em vez de encolher. */}
            <div className="mx-auto flex shrink-0 items-start rounded-sm bg-white py-[96px] pr-[57px] text-slate-900 shadow-lg [text-size-adjust:none] [-webkit-text-size-adjust:none]"
                style={{ width: PAGE_W, minHeight: PAGE_H }}>
                <div aria-hidden className="ml-[21px] w-[36px] shrink-0 select-none border-r border-red-300 pr-[8px] text-right text-[12px] tabular-nums text-slate-400">
                    {Array.from({ length: onChange ? rows : lines }, (_, i) => (
                        <div key={i} style={{ height: LINE, lineHeight: `${LINE}px` }} className={cn(!!onChange && i >= limit && "font-bold text-red-600")}>{i + 1}</div>
                    ))}
                </div>
                <div className="relative shrink-0 pl-[12px]" style={{ width: TEXT_W + 12, minHeight: (onChange ? rows : lines) * LINE }}>
                    {/* Pauta com bordas: um fundo em degradê perde linhas quando o zoom é reduzido. */}
                    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0">
                        {Array.from({ length: onChange ? rows : lines }, (_, i) => (
                            <div key={i} className="border-b border-slate-300" style={{ height: LINE }} />
                        ))}
                    </div>
                    <div ref={sheet} className="relative" style={{ top: DROP, fontSize: FONT, lineHeight: `${LINE}px` }}>
                        <EditorContent editor={editor} className={cn(paperFont.className, "break-words [&_span[style*=font-size]]:leading-[0] [&_.ProseMirror]:outline-none [&_li]:!m-0 [&_ol]:!my-0 [&_ol]:list-decimal [&_ol]:pl-[32px] [&_p]:!m-0 [&_p]:indent-[48px] [&_li_p]:indent-0 [&_ul]:!my-0 [&_ul]:list-disc [&_ul]:pl-[32px]")} />
                    </div>
                </div>
            </div>
        </div>
    );
}
