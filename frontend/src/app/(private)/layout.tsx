import { getAppearanceAction } from "@/actions/layout.actions";
import { getProfilesAction } from "@/actions/profiles.actions";
import { getTopicsAction } from "@/actions/topics.actions";
import { ReviewLimitProvider, type ReviewLimitInfo } from "@/components/review-limit-provider";
import { buildReviewLoad } from "@/lib/review-limit";
import { Navbar2 } from "@/components/Navbar2";
import { ThemeProvider } from "@/components/theme-provider";
import { fontVariables } from "@/lib/fonts";
import { countDueReviews } from "@/lib/review-due";
import { ContentShell } from "@/components/content-shell";
import { NavPrefsProvider } from "@/components/nav-prefs-provider";
import { mergePrefs, PREF_COOKIES, readPrefs, type AppearancePrefs } from "@/lib/layout-preference";
import { PROFILE_COOKIE } from "@/lib/profile-cookie";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Toaster } from 'react-hot-toast';
import "../globals.css";

export const metadata: Metadata = {
  title: {
    default: "Organiza Estudos",
    template: "%s | Organiza Estudos",
  },
};

export const dynamic = 'force-dynamic'

/**
 * Selo do menu (revisões de hoje + atrasadas) e o limite diário de revisões do perfil.
 * Se a API falhar, o menu só fica sem o selo e as previsões saem sem o limite.
 */
async function getReviewInfo(): Promise<{ pending: number; limit: ReviewLimitInfo }> {
  try {
    const [topics, profiles] = await Promise.all([getTopicsAction(), getProfilesAction().catch(() => null)]);
    const active = profiles?.profiles.find((profile) => profile.id === profiles.activeProfileId);
    const load = buildReviewLoad(topics.filter((topic) => topic.status === "CONCLUIDO"));
    return { pending: countDueReviews(topics), limit: { limit: active?.reviewDailyLimit ?? null, load } };
  } catch {
    return { pending: 0, limit: { limit: null, load: {} } };
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Quando o perfil muda, o conteúdo é recriado do zero. Sem isso, telas que copiam os dados
  // do servidor para um useState (ex.: ciclo de estudos) continuariam mostrando o perfil anterior.
  const cookieStore = await cookies();
  const profileKey = cookieStore.get(PROFILE_COOKIE)?.value ?? "default";
  const getCookie = (name: string) => cookieStore.get(name)?.value;
  const hasToken = Boolean(cookieStore.get("token")?.value);
  const [reviewInfo, account] = hasToken
    ? await Promise.all([getReviewInfo(), getAppearanceAction()])
    : [{ pending: 0, limit: { limit: null, load: {} } }, null];
  const prefs = mergePrefs(account ?? {}, getCookie);

  // Conta que nunca salvou nada: envia o que este navegador já tinha escolhido, para não se perder.
  let toUpload: Partial<AppearancePrefs> | undefined;
  if (account && Object.keys(account).length === 0) {
    const local = readPrefs(getCookie);
    const chosen = (Object.keys(PREF_COOKIES) as (keyof AppearancePrefs)[]).filter((key) => getCookie(PREF_COOKIES[key]) !== undefined);
    if (chosen.length > 0) toUpload = Object.fromEntries(chosen.map((key) => [key, local[key]]));
  }

  return (
    <html
      lang="pt-BR"
      className={cn("h-full", "antialiased", "font-sans", fontVariables)}
      data-density={prefs.density}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col mx-auto max-w-[1920px]">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <Toaster
            position="bottom-right"
            containerClassName="max-xl:mb-20"
            toastOptions={{
              className: "glass-popover",
              style: {
                background: "var(--popover)",
                color: "var(--popover-foreground)",
                borderRadius: "1rem",
                backdropFilter: "blur(20px)",
              },
            }}
          />
          <div aria-hidden className="ambient" />
          <NavPrefsProvider initial={prefs} toUpload={toUpload}>
            <Navbar2 hasToken={hasToken} pendingReviews={reviewInfo.pending} />
            <ReviewLimitProvider value={reviewInfo.limit}>
              <ContentShell profileKey={profileKey}>{children}</ContentShell>
            </ReviewLimitProvider>
          </NavPrefsProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
