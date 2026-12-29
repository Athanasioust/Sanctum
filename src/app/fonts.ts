import type { CSSProperties } from "react";
import { Cinzel, Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";

/**
 * The app's fonts, each followed by a companion for the letters it lacks.
 *
 * Geist, Geist Mono and Cinzel have no Greek. The companions declare only the
 * Greek ranges, so every other character is drawn exactly as it would be
 * without them, and their files load only on a page that shows Greek.
 */
const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// next/font reads its options at build time, so they have to be written out
// as literals in each call. The ranges are the ones Google Fonts uses.
const interGreek = localFont({
  src: "../../public/fonts/greek/inter-greek.woff2",
  weight: "100 900",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+0370-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03FF" },
  ],
});
const interGreekExt = localFont({
  src: "../../public/fonts/greek/inter-greek-ext.woff2",
  weight: "100 900",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+1F00-1FFF" }],
});
// Caudex comes in 400 and 700 only. With both loaded, the browser uses 700 for
// Cinzel's 600 and 700, and 400 for its 400 and 500, so no weight is faked.
const caudexGreek = localFont({
  src: [
    { path: "../../public/fonts/greek/caudex-greek-400.woff2", weight: "400" },
    { path: "../../public/fonts/greek/caudex-greek-700.woff2", weight: "700" },
  ],
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+0370-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03FF" },
  ],
});
const caudexGreekExt = localFont({
  src: [
    { path: "../../public/fonts/greek/caudex-greek-ext-400.woff2", weight: "400" },
    { path: "../../public/fonts/greek/caudex-greek-ext-700.woff2", weight: "700" },
  ],
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+1F00-1FFF" }],
});
const jetbrainsMonoGreek = localFont({
  src: "../../public/fonts/greek/jetbrains-mono-greek.woff2",
  weight: "100 800",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+0370-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03FF" },
  ],
});

type LoadedFont = { style: { fontFamily: string } };

/**
 * "Geist", Greek, "Geist Fallback". The companion goes before the fallback
 * next/font adds, which is a resized Arial and would draw Greek itself.
 */
function stack(font: LoadedFont, ...greek: LoadedFont[]): string {
  const [first, ...fallbacks] = font.style.fontFamily.split(/\s*,\s*/);
  return [first, ...greek.map((g) => g.style.fontFamily), ...fallbacks].join(", ");
}

/** For the `style` of `<html>`: the variables globals.css and Tailwind read. */
export const fontVariables = {
  "--font-sans": stack(geist, interGreek, interGreekExt),
  "--font-mono": stack(geistMono, jetbrainsMonoGreek),
  "--font-heading": stack(cinzel, caudexGreek, caudexGreekExt),
} as CSSProperties;
