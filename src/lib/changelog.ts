/**
 * What changed in each release, newest first. The "What's new" dialog shows
 * the entries newer than the last version the DM dismissed it for.
 *
 * Add an entry here when bumping the version in package.json.
 */

export type ChangelogEntry = {
  version: string;
  /** ISO date of the release. */
  date: string;
  highlights: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.6.0",
    date: "2026-12-29",
    highlights: [
      "Sanctum speaks Greek: choose Ελληνικά in Settings, Language. It covers the whole app and the player view, in everyday Greek, and keeps the English words Greek tables really use, like initiative, session and spell slot.",
      "Every screen is now translated, in German, French, Spanish, Italian, Portuguese and Greek: forms, menus, tooltips, confirmations, error messages, exports and the desktop app's own menu. Numbers and dates follow your language too. Rules text, spell and monster names and generator results stay in English.",
      "Your players see your language: the player view on their phones now follows the language you picked. It used to be English on every device.",
      "Greek letters have their own matching fonts, on screen, in handout PDFs and pictures, and in atlas exports, even if you use the app in English.",
      "Search and the filter boxes ignore accents and capitals: \"μαχη\" finds \"Μάχη\" and \"senor\" finds \"Señor\". Lists are sorted by your language's alphabet.",
      "PDF character sheets print Greek, Cyrillic, Polish and other letters that used to disappear. If a character still can't be printed, it shows as \"?\" and Sanctum tells you which one.",
      "Exported files keep their real name, so a campaign called \"Κρύπτη\" no longer saves as \"campaign\".",
      "Safer updates: before a new version changes your database, Sanctum saves a backup of it as it was. If that backup can't be made, you're told.",
      "Fixes: restoring a backup from Settings now works on Windows. The sample campaign's maps show on players' phones. The save button on the character, NPC and session forms is no longer half hidden behind the floating tools on smaller screens.",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-12-22",
    highlights: [
      "Better notes: notes, handouts, mind maps and atlas markers now understand tables, checklists and links. Tick a checklist box right on the notes board and it saves itself; players and exports see it as it stands. Links open in your browser. Text inside code blocks is now left exactly as you typed it.",
      "Note templates: \"New from template\" on the notes board starts you off with a session prep, session recap, NPC, location or shop note. \"Formatting help\" next to the editor shows everything you can type, including :::secret.",
      "Soundpad crossfade: music and ambience now fade into each other when you change track, start, stop or load a soundscape. Set it from 0 to 10 seconds on the Soundpad page; 0 brings back the hard cut. \"Stop everything\" is still instant.",
      "Soundpad number keys: give 1 to 9 and 0 to any sound or soundscape and play it from any campaign page, even in the middle of a fight. Keys are saved per campaign and travel with campaign export.",
      "The soundpad's volumes and tracks, and the way you left the sidebar, are now remembered between launches of the desktop app. Nothing starts playing by itself.",
      "Keyboard shortcuts: press ? on any campaign page to see them all. d opens the dice, m the soundpad, n a new note, and g followed by a letter goes to a section. They work on Greek and other non-Latin keyboard layouts too, and the combat keys are unchanged.",
      "The difficulty shown during a fight now matches the Encounter Builder: it uses the rules you planned with (2024 or 2014) and counts extra players and monsters you added by CR alone.",
      "Fixes: loading a soundscape now really plays it at its saved volumes. Offline atlas exports include the sample campaign's maps, and tell you if a map had to be left out. Error text is easier to read in the High Contrast theme. Deleting a campaign also removes its characters' spells, spell slots and items, and leftovers from campaigns deleted earlier are cleaned up once, after a backup.",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-12-17",
    highlights: [
      "Animated dice: rolls now tumble across the dice roller and land on the result, for every die from d4 to d100 (shown as a percentile die and a d10), advantage and saved rolls included. The roll itself is decided the moment you click and logged straight away; the dice only show it. Click the dice to skip ahead, or turn off \"Animated dice\" in the roller for the plain number. Rolls are instant automatically if your system asks for reduced motion.",
      "Encounter Builder, 2024 rules: plan a fight before the session and see Easy, Medium, Hard or Deadly using the 2024 Dungeon Master's Guide XP budgets, with the party's budget and the monsters' total XP shown side by side and a one-line verdict. Add players by level even if they aren't characters in the campaign, and monsters by CR without a stat block. The 2014 rules are one click away. Saved encounters keep their plan, so you can reopen and adjust them later. Find it from Combat or with Ctrl+K.",
      "Battle map, DM-only layer: switch \"Draw on\" to DM only and your shapes, arrows and labels go on a private layer that players never receive, not even hidden. Show or hide it any time to declutter your view.",
      "Battle map, movement trails: each token leaves a faint trail from where it stood at the start of the round, reset when the round advances. Trails are for your eyes only.",
      "Battle map fix: the map now opens fitted to your screen so you can see every square and every token, with zoom in, zoom out and Fit buttons. Tokens your players can't see (hidden, or standing in fog) stay clearly visible to you, drawn faded and dashed.",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-12-13",
    highlights: [
      "Handout export: save any handout as a PDF or a PNG image from its Export menu, styled as a sheet of parchment with its title, text and picture, ready to drop into Discord or another VTT. The desktop app asks where to save it and can show the file in its folder; in a browser, the handout opens ready to print or save as PDF.",
      "Secret marks: put a passage between a :::secret line and a ::: line and it becomes DM-only. You see it in a dashed \"DM only\" box; players never receive it, even when the handout or atlas marker is revealed. Exports for sharing leave secrets out too, and a handout with secrets also offers a clearly marked DM copy that keeps them.",
      "Hidden monster names: monsters and NPCs now show on the player view as \"Creature A\", \"Creature B\" (or \"Unknown creature\" when there is only one) until you reveal the name with the new Name toggle in the combat tracker. The real name is not sent to players' devices until then, and battle-map tokens follow suit. Player characters always show by name, and combatants from before this update keep showing theirs.",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-12-08",
    highlights: [
      "Saved rolls: save a roll with a name, a formula and a roll mode (\"Longsword attack\", 1d20+7, or \"Fireball\", 8d6) and re-roll it with one click from the dice roller. Edit, rename, reorder and delete them as you like. Saved rolls land in the combat log like any other roll, are kept per campaign and travel with campaign export.",
      "Condition countdown: a condition with a duration in rounds now counts down on the creature's own turn and, when it runs out, is highlighted as expired with a notice naming the creature and the condition. Remove it with one click, or give it new rounds to keep it going. Prefer the old behaviour? Turn on \"Auto-remove expired conditions\" in the conditions dialog. Conditions without a duration work exactly as before.",
      "The dice roller is now fully translated into all six languages, including its roll modes, helper text and formula errors.",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-11-25",
    highlights: [
      "Colour themes: pick Candlelight (the new candle-gold default), Parchment, Arcane, Forest, Crimson or High Contrast in Settings. Arcane is closest to the old look, and High Contrast follows your system's light or dark setting. The theme covers every page, the battle map, the atlas and the player view, and is remembered between launches.",
      "No more lost notes: location notes, sticky notes, quests, story events and session prep now save as you type and when you click away, with a Saved indicator. A dialog with typed text no longer closes on a stray click, and long notes scroll properly.",
      "Not sure where a note goes? Short hints now say it: notes about a place go on that location, a session's planned encounter or dungeon goes in Sessions, and the ongoing plot goes in Story.",
      "Your own generator lists: add your own names, rumors, quest hooks and more to any generator from My lists. Paste a whole list or import a .txt file, then mix your entries in with the built-ins or use only yours. Lists are saved per campaign and travel with campaign export.",
      "Fix: editing a quest no longer clears its sub-objectives, and error text is easier to read on dark themes.",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-11-09",
    highlights: [
      "A guided tour: seven short stops through Sanctum's highlights: character sheets, the combat tracker, the battle map, the world atlas, generators and ⌘K search. Start it any time from the new Help button (bottom right) or Settings. It only points at things, so it never changes your data.",
      "The tour runs on the Sample Campaign, which now includes a world atlas with linked markers, a shop and a second magic item. Loading it again reopens the same copy instead of making another, and it never touches your own campaigns. New installs get a one-time welcome that offers the tour or goes straight to creating your first campaign.",
      "Safer local-network sharing: other devices on your Wi-Fi can now open only the player view, and only through the link or QR code in Settings, which carries a secret key. The rest of Sanctum stays on your computer. Regenerate the link in Settings to cut off every old one at once.",
      "Combat: an \"Acted\" marker on each combatant (or minion group) that ticks itself when their turn ends and clears each new round, with an \"X of Y acted\" count under the round number. The Lair Actions row now stands out when initiative reaches 20.",
      "Homebrew has its own place in the sidebar, under Resources.",
      "Dice roller fix: changing the dice count, the die or the modifier now updates the formula, so a roll never uses a stale one. A formula you type by hand, like 4d6kh3, is kept until you change a control.",
    ],
  },
  {
    version: "0.8.0",
    date: "2026-11-08",
    highlights: [
      "Generators: roll up NPCs, taverns, settlements, treasure, quest hooks, rumors, names and weather in one click, fully offline, with no AI. Reroll or lock any single field, then save the result as a real NPC, shop, location, quest or rumor, add loot to a shop, or drop it onto an Atlas map.",
      "Search everything: ⌘K / Ctrl+K now finds every kind of record (shops, factions, notes, sessions, map markers, roll tables and more) and matches the text inside them, not just names. Results open the record itself.",
      "The palette also runs commands: create a quest or note, roll a d20, open the player view or settings, jump to a generator, or reveal a handout to players with Shift+Enter.",
      "Player view privacy: the player screen now gets only what players may see from the server. Hidden and fogged tokens, unrevealed handouts and clocks, monster hit points and the unfogged battle-map image are no longer sent to players' devices at all.",
    ],
  },
  {
    version: "0.7.0",
    date: "2026-10-29",
    highlights: [
      "World is now an interactive atlas: upload a map image and pan and zoom it like a real map, then drop markers with Markdown popups, icons and categories you can rename, recolour and extend.",
      "Link a marker to a location, NPC, quest, shop, faction, handout or rumor and click straight through to it. Location, NPC and shop pages show which maps they appear on.",
      "Nest maps from continent to city: a marker can be a portal into a child map, with a breadcrumb back up. Existing location maps and their pins were carried over automatically.",
      "Reveal a map to the player view, with exploration fog you paint away as the party explores. Fogged areas and hidden markers are never sent to the players' screens.",
      "Export a map (or a whole map tree) as one interactive HTML file that works offline in any browser, in a full DM version or a players-only version that respects the fog.",
    ],
  },
  {
    version: "0.6.1",
    date: "2026-10-27",
    highlights: [
      "Optional update check: turn on Settings → Check for updates and Sanctum asks GitHub once per launch whether a newer version is out. Off by default, and nothing about you or your campaigns is sent.",
    ],
  },
  {
    version: "0.6.0",
    date: "2026-10-26",
    highlights: [
      "Encounter difficulty: the builder and the live tracker rate fights Easy to Deadly against your party, and suggest monsters that fit.",
      "Boss fights: legendary-action pips, a Lair Actions row at initiative 20, and reaction markers that reset on each creature's turn.",
      "Minion groups: add a pack as one \"5× Goblin\" initiative row that takes one turn and still tracks each member's HP.",
      "Timed conditions that drop off by themselves, and limited-use abilities (Second Wind, Channel Divinity…) restored by rests.",
      "Portraits for characters and NPCs, used as round token art on the battle map and the player view.",
      "Area damage: drop a fireball template and apply damage, with save-for-half, to everything under it.",
      "Players can drag their own tokens from the player view on their phones (opt-in, LAN only).",
      "Progress clocks on the dashboard, optionally shown to players.",
      "Pop the combat tracker or soundpad out into its own window, and run combat from the keyboard (press ? in combat).",
      "Saved encounters and location random-encounter tables, bulk select with undo, more languages (Spanish, Italian, Portuguese) and a sample campaign for new installs.",
      "Copy or export a fight's combat log, plus keyboard focus rings and screen-reader labels throughout.",
    ],
  },
  {
    version: "0.5.2",
    date: "2026-08-12",
    highlights: ["The player view no longer hands out a link phones cannot open."],
  },
];

/** The running app's version, baked in at build time (see next.config.ts). */
export const APP_VERSION = process.env.NEXT_PUBLIC_SANCTUM_VERSION ?? CHANGELOG[0].version;

/** Compare dotted versions numerically: negative if a < b, 0 if equal, positive if a > b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * Entries newer than `lastSeen`, up to the running version. With nothing seen
 * yet (an install updated from before this dialog existed) only the current
 * release is shown — the DM was already using the older ones.
 */
export function entriesSince(lastSeen: string | null): ChangelogEntry[] {
  return CHANGELOG.filter((e) =>
    lastSeen === null
      ? compareVersions(e.version, APP_VERSION) === 0
      : compareVersions(e.version, APP_VERSION) <= 0 && compareVersions(e.version, lastSeen) > 0,
  );
}
