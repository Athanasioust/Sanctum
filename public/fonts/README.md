# Bundled fonts

Everything here is unmodified, licensed under the SIL Open Font License 1.1, and ships inside the app so nothing is fetched at runtime.

| Folder | Fonts | Used for | License |
| --- | --- | --- | --- |
| `greek/` | Inter, Caudex, JetBrains Mono: the Greek subsets as Google Fonts serves them | Greek letters on screen, in print and in exports (`src/app/fonts.ts`, `src/lib/atlas/export.ts`) | `OFL-*.txt` |
| `liberation/` | Liberation Sans and Serif 2.1.5 | Greek, Cyrillic and Latin Extended in the PDF character sheet; only the letters used are embedded | `LICENSE` |

Geist, Geist Mono and Cinzel, also under the OFL, are added at build time by `next/font/google`.
