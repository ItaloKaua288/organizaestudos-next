/** Transforma o texto de uma prova em questões de múltipla escolha ou de Certo/Errado. */

export type ParsedQuestion = {
    /** Item de Certo/Errado. */
    ce: boolean;
    n: number;
    enun: string;
    alts: string[];
    /** Letra correta segundo o gabarito ("" = sem gabarito). */
    gab: string;
    marcada: string;
    cortadas: string[];
};

type Draft = { n: number; enun: string[]; alts: string[]; gab: string; ce?: boolean; pre?: boolean };

const answerLetter = (value: string) => (/^certo$/i.test(value) ? "C" : /^errado$/i.test(value) ? "E" : value.toUpperCase());
const RIGHT_WRONG = /(?:(?:\(\s*\)|\b[CE]\))\s*)?\b(?:certo|errado)\b(?:\s*[\/|;,-]?\s*(?:(?:\(\s*\)|\b[CE]\))\s*)?(?:certo|errado)\b)*\s*(?:\(\s*\))?\s*$/i;

export function parseQuestions(raw: string): ParsedQuestion[] {
    const lines = raw.replace(/\r/g, "").split("\n");
    const answers: Record<number, string> = {};
    const keyStart = lines.findIndex((l) => /^\s*gabarito\b/i.test(l) && /\d\s*[-–.):=]?\s*(?:certo|errado|[A-E])\b/i.test(lines.slice(lines.indexOf(l)).join(" ")));

    let body = lines;
    if (keyStart >= 0) {
        const key = lines.slice(keyStart).join(" ").replace(/^\s*gabarito\s*:?/i, "");
        for (const m of key.matchAll(/(\d+)\s*[-–.):=]?\s*(certo|errado|[A-E])\b/gi)) answers[+m[1]] = answerLetter(m[2]);
        body = lines.slice(0, keyStart);
    }

    const heading = /^\s*(?:\*\*)?quest[ãa]o\s*(?:n[º°.]\s*)?(\d+)(?:\*\*)?\s*[.:)\-–]?\s*(.*)$/i;
    const hasHeadings = body.some((l) => heading.test(l));
    const list: Draft[] = [];
    let q = null as Draft | null;
    const start = (n?: number) => {
        q = { n: n || list.length + 1, enun: [], alts: [], gab: "" };
        list.push(q);
        return q;
    };

    for (const line of body) {
        const l = line.trim();
        const t = hasHeadings ? l.match(heading) : l.match(/^(\d+)\s*[.)]\s+(.*)$/);
        const nextItem = t && !hasHeadings && q && !q.alts.length && +t[1] === q.n + 1 && (q.ce || /^[CE]$/.test(answers[q.n] || q.gab));

        if (t && !hasHeadings && q && q.pre && !q.alts.length && t[1] === "1" && /^[CE]$/.test(answers[1] || "")) {
            list.pop();
            q = null;
        }

        if (t && (hasHeadings || !q || q.alts.length > 1 || nextItem)) {
            const created = start(+t[1]);
            if (t[2]) {
                const m = t[2].match(RIGHT_WRONG);
                if (m && /\(|certo\W+errado/i.test(m[0])) {
                    created.ce = true;
                    created.enun.push(t[2].slice(0, m.index));
                } else {
                    if (/\(\s*\)\s*$/.test(t[2])) created.ce = true;
                    created.enun.push(t[2]);
                }
            }
            continue;
        }

        if (!q) {
            if (!l || hasHeadings) continue;
            start().pre = true;
        }
        const current = q!;

        const m = !current.alts.length && l.match(RIGHT_WRONG);
        if (m && (m.index === 0 || /\(\s*\)|certo\W+errado/i.test(m[0]))) {
            current.ce = true;
            if (m.index) current.enun.push(l.slice(0, m.index));
            continue;
        }

        const expected = "ABCDE"[current.alts.length];
        const alternative = expected && l.match(new RegExp("^\\(?" + expected + "(?:\\s*[).\\-–:]\\s*(.*))?$", "i"));
        if (alternative) {
            current.alts.push((alternative[1] || "").trim());
            continue;
        }

        const inline = l.match(/^(?:gabarito|resposta)\s*:?\s*(certo|errado|[A-E])\b/i);
        if (inline) {
            current.gab = answerLetter(inline[1]);
            continue;
        }

        if (!current.alts.length) {
            current.enun.push(l);
            continue;
        }
        if (!l) continue;

        const last = current.alts.length - 1;
        if (!hasHeadings && current.alts[last] && current.alts.length >= 4) start().enun.push(l);
        else current.alts[last] = (current.alts[last] + " " + l).trim();
    }

    for (const item of list) {
        const answer = answers[item.n] || item.gab;
        const statement = item.enun.join(" ");
        if (!item.alts.length && statement.trim() && !/\bA\).*\bB\)/.test(statement) && (item.ce || hasHeadings || /^[CE]$/.test(answer))) {
            item.ce = true;
            item.alts = ["Certo", "Errado"];
        } else item.ce = false;
    }

    return list
        .filter((item) => item.alts.length > 1)
        .map((item) => ({ ce: Boolean(item.ce), n: item.n, enun: item.enun.join("\n").trim(), alts: item.alts, gab: answers[item.n] || item.gab, marcada: "", cortadas: [] }));
}
