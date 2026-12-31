import { Geist, Geist_Mono, Sora, Tinos } from "next/font/google";

// Corpo do texto: Geist. Títulos e números grandes: Sora.
export const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  // Pouco usada: não precisa ser pré-carregada no caminho crítico.
  preload: false,
});

export const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
  display: "swap",
});

// Folha de redação: mesma métrica da Times New Roman em todos os aparelhos,
// para as linhas quebrarem sempre nos mesmos pontos.
export const paperFont = Tinos({
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const fontVariables = `${geistSans.variable} ${geistMono.variable} ${sora.variable}`;
