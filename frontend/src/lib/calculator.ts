/** Calculadora do marcador: + − × ÷, parênteses, potência, raiz, fatorial e porcentagem (sem usar eval). */

type Value = { n: number; percent: boolean };

export function calculate(expression: string): number | null {
    const text = expression.replace(/\s/g, "").replace(/,/g, ".").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
    let at = 0;

    const eat = (char: string) => {
        if (text[at] !== char) return false;
        at++;
        return true;
    };

    const sum = (): number => {
        let total = product().n;
        for (;;) {
            const sign = eat("+") ? 1 : eat("-") ? -1 : 0;
            if (!sign) return total;
            const next = product();
            // "200 + 10%" soma 10% de 200, como nas calculadoras comuns.
            total += sign * (next.percent ? total * next.n : next.n);
        }
    };

    const product = (): Value => {
        let left = unary();
        for (;;) {
            if (eat("*")) left = { n: left.n * unary().n, percent: false };
            else if (eat("/")) left = { n: left.n / unary().n, percent: false };
            else return left;
        }
    };

    const unary = (): Value => {
        if (eat("-")) {
            const value = unary();
            return { ...value, n: -value.n };
        }
        if (eat("√")) return { n: Math.sqrt(unary().n), percent: false };
        return power();
    };

    const power = (): Value => {
        const base = postfix();
        return eat("^") ? { n: base.n ** unary().n, percent: false } : base;
    };

    const postfix = (): Value => {
        let value: Value = { n: atom(), percent: false };
        for (;;) {
            if (eat("!")) value = { n: factorial(value.n), percent: false };
            else if (eat("%")) value = { n: value.n / 100, percent: true };
            else return value;
        }
    };

    const atom = (): number => {
        if (eat("(")) {
            const inside = sum();
            // Parêntese esquecido no fim é aceito.
            if (!eat(")") && at < text.length) return NaN;
            return inside;
        }
        const match = /^(\d+\.?\d*|\.\d+)/.exec(text.slice(at));
        if (!match) return NaN;
        at += match[0].length;
        return Number(match[0]);
    };

    if (!text) return null;
    const result = sum();
    return at === text.length && Number.isFinite(result) ? result : null;
}

function factorial(n: number): number {
    if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
    let result = 1;
    for (let i = 2; i <= n; i++) result *= i;
    return result;
}

/** Resultado com vírgula decimal e sem os restos de arredondamento (0,1 + 0,2 = 0,3). */
export const formatResult = (value: number) => String(Number(value.toPrecision(12))).replace(".", ",");
