import "server-only";
import { z } from "zod";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  campaigns,
  characters,
  characterResources,
  spells,
  spellSlots,
  inventoryItems,
  npcs,
  encounters,
  combatParticipants,
  locations,
  storyEvents,
  factions,
  calendarEvents,
  shops,
  shopItems,
  rollTables,
  sessionPreps,
  notes,
  quests,
  magicItems,
  handouts,
  rumors,
  npcRelationships,
  combatLogEntries,
  battleMaps,
  soundAssets,
  soundscapes,
  soundpadMixers,
  mindMaps,
  homebrewSpells,
  homebrewFeats,
  documents,
  clocks,
  atlasMaps,
  atlasCategories,
  atlasMarkers,
  generatorLists,
  savedRolls,
} from "@/db/schema";
import type { AtlasLinkType, BattleToken, EncounterPlan, MindMapNode, SoundscapeTrack } from "@/db/schema";
import { ApiError } from "@/lib/api";
import {
  campaignCreateSchema,
  characterCreateSchema,
  characterResourceCreateSchema,
  npcCreateSchema,
  locationCreateSchema,
  spellCreateSchema,
  spellSlotCreateSchema,
  inventoryItemCreateSchema,
  participantCreateSchema,
  encounterCreateSchema,
  storyEventCreateSchema,
  factionCreateSchema,
  calendarEventCreateSchema,
  shopCreateSchema,
  shopItemCreateSchema,
  rollTableCreateSchema,
  sessionPrepCreateSchema,
  noteCreateSchema,
  questCreateSchema,
  magicItemCreateSchema,
  handoutCreateSchema,
  rumorCreateSchema,
  npcRelationshipCreateSchema,
  combatLogEntryCreateSchema,
  battleMapCreateSchema,
  soundAssetCreateSchema,
  soundscapeCreateSchema,
  mixerStateSchema,
  soundHotkeySchema,
  mindMapCreateSchema,
  homebrewSpellCreateSchema,
  homebrewFeatCreateSchema,
  documentCreateSchema,
  clockCreateSchema,
  generatorListCreateSchema,
  savedRollCreateSchema,
  atlasMapCreateSchema,
  atlasMapUpdateSchema,
  atlasCategoryCreateSchema,
  atlasMarkerCreateSchema,
} from "@/lib/validators";

export const EXPORT_VERSION = 1;

/** Drop identity/timestamp columns so re-inserts regenerate them. */
function strip<T extends Record<string, unknown>>(row: T): Record<string, unknown> {
  const rest = { ...row };
  delete rest.id;
  delete rest.createdAt;
  delete rest.updatedAt;
  delete rest.completedAt;
  return rest;
}

/* -------------------------------------------------------------------------- */
/*  Export                                                                     */
/* -------------------------------------------------------------------------- */

export async function exportCampaign(campaignId: number) {
  const [campaign] = await db.select().from(campaigns).where(eq(campaigns.id, campaignId));
  if (!campaign) throw new ApiError("Campaign not found", 404);

  const [
    characterRows,
    npcRows,
    locationRows,
    storyRows,
    factionRows,
    calendarRows,
    shopRows,
    rollTableRows,
    sessionRows,
    noteRows,
    encounterRows,
    questRows,
    magicItemRows,
    handoutRows,
    rumorRows,
    relationshipRows,
    battleMapRows,
    soundAssetRows,
    soundscapeRows,
    mindMapRows,
    homebrewSpellRows,
    homebrewFeatRows,
    documentRows,
    clockRows,
    atlasMapRows,
    atlasCategoryRows,
    generatorListRows,
    savedRollRows,
    mixerRows,
  ] = await Promise.all([
    db.select().from(characters).where(eq(characters.campaignId, campaignId)),
    db.select().from(npcs).where(eq(npcs.campaignId, campaignId)),
    db.select().from(locations).where(eq(locations.campaignId, campaignId)),
    db.select().from(storyEvents).where(eq(storyEvents.campaignId, campaignId)),
    db.select().from(factions).where(eq(factions.campaignId, campaignId)),
    db.select().from(calendarEvents).where(eq(calendarEvents.campaignId, campaignId)),
    db.select().from(shops).where(eq(shops.campaignId, campaignId)),
    db.select().from(rollTables).where(eq(rollTables.campaignId, campaignId)),
    db.select().from(sessionPreps).where(eq(sessionPreps.campaignId, campaignId)),
    db.select().from(notes).where(eq(notes.campaignId, campaignId)),
    db.select().from(encounters).where(eq(encounters.campaignId, campaignId)),
    db.select().from(quests).where(eq(quests.campaignId, campaignId)),
    db.select().from(magicItems).where(eq(magicItems.campaignId, campaignId)),
    db.select().from(handouts).where(eq(handouts.campaignId, campaignId)),
    db.select().from(rumors).where(eq(rumors.campaignId, campaignId)),
    db.select().from(npcRelationships).where(eq(npcRelationships.campaignId, campaignId)),
    db.select().from(battleMaps).where(eq(battleMaps.campaignId, campaignId)),
    db.select().from(soundAssets).where(eq(soundAssets.campaignId, campaignId)),
    db.select().from(soundscapes).where(eq(soundscapes.campaignId, campaignId)),
    db.select().from(mindMaps).where(eq(mindMaps.campaignId, campaignId)),
    db.select().from(homebrewSpells).where(eq(homebrewSpells.campaignId, campaignId)),
    db.select().from(homebrewFeats).where(eq(homebrewFeats.campaignId, campaignId)),
    db.select().from(documents).where(eq(documents.campaignId, campaignId)),
    db.select().from(clocks).where(eq(clocks.campaignId, campaignId)),
    db.select().from(atlasMaps).where(eq(atlasMaps.campaignId, campaignId)),
    db.select().from(atlasCategories).where(eq(atlasCategories.campaignId, campaignId)),
    db.select().from(generatorLists).where(eq(generatorLists.campaignId, campaignId)),
    db
      .select()
      .from(savedRolls)
      .where(eq(savedRolls.campaignId, campaignId))
      .orderBy(savedRolls.sortOrder, savedRolls.id),
    db.select().from(soundpadMixers).where(eq(soundpadMixers.campaignId, campaignId)),
  ]);

  const charIds = characterRows.map((c) => c.id);
  const npcIds = npcRows.map((n) => n.id);
  const ownerIds = [...charIds, ...npcIds];
  const charSet = new Set(charIds);
  const npcSet = new Set(npcIds);
  const shopIds = shopRows.map((s) => s.id);
  const encounterIds = encounterRows.map((e) => e.id);
  const atlasMapIds = atlasMapRows.map((m) => m.id);

  const [spellRows, slotRows, inventoryRows, shopItemRows, participantRows, combatLogRows, resourceRows, atlasMarkerRows] = await Promise.all([
    ownerIds.length ? db.select().from(spells).where(inArray(spells.ownerId, ownerIds)) : [],
    ownerIds.length ? db.select().from(spellSlots).where(inArray(spellSlots.ownerId, ownerIds)) : [],
    ownerIds.length ? db.select().from(inventoryItems).where(inArray(inventoryItems.ownerId, ownerIds)) : [],
    shopIds.length ? db.select().from(shopItems).where(inArray(shopItems.shopId, shopIds)) : [],
    encounterIds.length ? db.select().from(combatParticipants).where(inArray(combatParticipants.encounterId, encounterIds)) : [],
    encounterIds.length ? db.select().from(combatLogEntries).where(inArray(combatLogEntries.encounterId, encounterIds)) : [],
    charIds.length ? db.select().from(characterResources).where(inArray(characterResources.characterId, charIds)) : [],
    atlasMapIds.length ? db.select().from(atlasMarkers).where(inArray(atlasMarkers.mapId, atlasMapIds)) : [],
  ]);

  const ownerMatch = <T extends { ownerId: number; ownerType: string }>(rows: T[]) =>
    rows.filter((r) => (r.ownerType === "character" ? charSet.has(r.ownerId) : npcSet.has(r.ownerId)));

  return {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    campaign,
    characters: characterRows,
    characterResources: resourceRows,
    npcs: npcRows,
    spells: ownerMatch(spellRows),
    spellSlots: ownerMatch(slotRows),
    inventoryItems: ownerMatch(inventoryRows),
    encounters: encounterRows,
    combatParticipants: participantRows,
    locations: locationRows,
    storyEvents: storyRows,
    factions: factionRows,
    calendarEvents: calendarRows,
    shops: shopRows,
    shopItems: shopItemRows,
    rollTables: rollTableRows,
    sessionPreps: sessionRows,
    notes: noteRows,
    quests: questRows,
    magicItems: magicItemRows,
    handouts: handoutRows,
    rumors: rumorRows,
    npcRelationships: relationshipRows,
    combatLogEntries: combatLogRows,
    battleMaps: battleMapRows,
    soundAssets: soundAssetRows,
    soundscapes: soundscapeRows,
    mindMaps: mindMapRows,
    homebrewSpells: homebrewSpellRows,
    homebrewFeats: homebrewFeatRows,
    documents: documentRows,
    clocks: clockRows,
    atlasMaps: atlasMapRows,
    atlasCategories: atlasCategoryRows,
    atlasMarkers: atlasMarkerRows,
    // 1.1: older exports simply lack this key; the importer treats it as empty.
    generatorLists: generatorListRows,
    // 1.2: likewise absent from older exports.
    savedRolls: savedRollRows,
    // 1.5: likewise. Hotkeys travel on the sounds and soundscapes themselves.
    soundpadMixer: mixerRows[0]?.state ?? null,
  };
}

export type CampaignBundle = Awaited<ReturnType<typeof exportCampaign>>;

/* -------------------------------------------------------------------------- */
/*  Import                                                                     */
/* -------------------------------------------------------------------------- */

type AnyRow = Record<string, unknown>;

function mapIds(ids: unknown, map: Map<number, number>): number[] {
  if (!Array.isArray(ids)) return [];
  return ids
    .map((i) => map.get(Number(i)))
    .filter((x): x is number => typeof x === "number");
}

/**
 * Point a plan's characters and monsters at the imported copies, so the tracker
 * and the builder recognise them. An entry whose record didn't come across
 * keeps its name, level and XP but loses the id.
 */
function remapPlan(
  plan: EncounterPlan | null,
  charMap: Map<number, number>,
  npcMap: Map<number, number>,
): EncounterPlan | null {
  if (!plan) return null;
  return {
    ...plan,
    party: plan.party.map((m) => ({
      ...m,
      characterId: m.characterId === undefined ? undefined : charMap.get(m.characterId),
    })),
    monsters: plan.monsters.map((m) => ({
      ...m,
      npcId: m.npcId === undefined ? undefined : npcMap.get(m.npcId),
    })),
  };
}

/**
 * Per-entity import schemas, derived from the create schemas with the columns
 * that the importer re-derives (foreign keys, id-array links) omitted. Every
 * imported row is validated against one of these before it is inserted: unknown
 * fields are stripped, enums/lengths/numeric ranges are enforced, and anything
 * that fails validation is skipped rather than written. This guarantees a
 * malicious or corrupt export file can never inject unexpected data.
 */
const ImportSchemas = {
  campaign: campaignCreateSchema,
  character: characterCreateSchema.omit({ campaignId: true }),
  characterResource: characterResourceCreateSchema.omit({ characterId: true }),
  npc: npcCreateSchema.omit({ campaignId: true }),
  location: locationCreateSchema.omit({ campaignId: true, parentLocationId: true }),
  spell: spellCreateSchema.omit({ ownerId: true }),
  spellSlot: spellSlotCreateSchema.omit({ ownerId: true }),
  inventory: inventoryItemCreateSchema.omit({ ownerId: true }),
  encounter: encounterCreateSchema.omit({ campaignId: true }).extend({
    roundNumber: z.number().int().min(1).max(100000).optional().default(1),
    currentTurnIndex: z.number().int().min(0).max(100000).optional().default(0),
    lairTurnActive: z.boolean().optional().default(false),
  }),
  participant: participantCreateSchema.omit({ encounterId: true, entityId: true }),
  story: storyEventCreateSchema.omit({
    campaignId: true,
    linkedNpcIds: true,
    linkedLocationIds: true,
  }),
  faction: factionCreateSchema.omit({ campaignId: true, keyNpcIds: true }),
  calendar: calendarEventCreateSchema.omit({ campaignId: true }),
  shop: shopCreateSchema.omit({ campaignId: true, locationId: true, ownerNpcId: true }),
  shopItem: shopItemCreateSchema.omit({ shopId: true }),
  rollTable: rollTableCreateSchema.omit({ campaignId: true, locationId: true }),
  session: sessionPrepCreateSchema.omit({
    campaignId: true,
    plannedEncounters: true,
    plannedNpcs: true,
  }),
  note: noteCreateSchema.omit({ campaignId: true }),
  quest: questCreateSchema.omit({
    campaignId: true,
    linkedNpcIds: true,
    linkedLocationIds: true,
  }),
  magicItem: magicItemCreateSchema.omit({ campaignId: true, characterId: true }),
  handout: handoutCreateSchema.omit({ campaignId: true }),
  rumor: rumorCreateSchema.omit({
    campaignId: true,
    sourceLocationId: true,
    sourceNpcId: true,
  }),
  relationship: npcRelationshipCreateSchema.omit({
    campaignId: true,
    sourceNpcId: true,
    targetNpcId: true,
  }),
  combatLog: combatLogEntryCreateSchema.omit({ encounterId: true }),
  battleMap: battleMapCreateSchema.omit({ campaignId: true, encounterId: true }),
  soundAsset: soundAssetCreateSchema.omit({ campaignId: true }),
  soundscape: soundscapeCreateSchema.omit({ campaignId: true }),
  mindMap: mindMapCreateSchema.omit({ campaignId: true }),
  homebrewSpell: homebrewSpellCreateSchema.omit({ campaignId: true }),
  homebrewFeat: homebrewFeatCreateSchema.omit({ campaignId: true }),
  document: documentCreateSchema.omit({ campaignId: true }),
  clock: clockCreateSchema.omit({ campaignId: true }),
  generatorList: generatorListCreateSchema.omit({ campaignId: true }),
  savedRoll: savedRollCreateSchema.omit({ campaignId: true }),
  atlasCategory: atlasCategoryCreateSchema.omit({ campaignId: true }),
  // The fogged player render isn't carried over; the editor re-renders it.
  atlasMap: atlasMapCreateSchema
    .omit({ campaignId: true, parentMapId: true, sourceLocationId: true })
    .extend(atlasMapUpdateSchema.pick({ revealToPlayers: true, fogEnabled: true, fog: true }).shape),
  atlasMarker: atlasMarkerCreateSchema.omit({
    mapId: true,
    categoryId: true,
    portalMapId: true,
    linkId: true,
  }),
};

/** Validate a bundle array, returning {raw, data} pairs for rows that pass. */
function validateRows<S extends z.ZodTypeAny>(
  schema: S,
  rows: unknown,
): { raw: AnyRow; data: z.infer<S> }[] {
  if (!Array.isArray(rows)) return [];
  const out: { raw: AnyRow; data: z.infer<S> }[] = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const raw = r as AnyRow;
    const parsed = schema.safeParse(strip(raw));
    if (parsed.success) out.push({ raw, data: parsed.data });
  }
  return out;
}

const rowId = (raw: AnyRow): number | null => {
  const n = Number(raw.id);
  return Number.isInteger(n) ? n : null;
};

/**
 * Create a fresh campaign from an exported bundle. The bundle is fully
 * validated, foreign keys are remapped to the new ids, and the whole thing runs
 * inside a single transaction so a failure rolls everything back (no orphaned
 * half-imported campaign is ever left behind).
 */
export async function importCampaign(raw: unknown): Promise<number> {
  if (!raw || typeof raw !== "object") throw new ApiError("Invalid import file", 422);
  const bundle = raw as Record<string, unknown>;

  const campParsed = ImportSchemas.campaign.safeParse(bundle.campaign);
  if (!campParsed.success) {
    throw new ApiError("Import file is missing or has invalid campaign data", 422);
  }

  return db.transaction((tx) => {
    const newCampaign = tx.insert(campaigns).values(campParsed.data).returning().all()[0];
    const campaignId = newCampaign.id;

    const charMap = new Map<number, number>();
    const npcMap = new Map<number, number>();
    const locMap = new Map<number, number>();
    const encMap = new Map<number, number>();
    const shopMap = new Map<number, number>();
    // Needed by battle maps, mind maps and soundscapes, which point at rows
    // whose ids all change on import.
    const participantMap = new Map<number, number>();
    const questMap = new Map<number, number>();
    const factionMap = new Map<number, number>();
    const soundAssetMap = new Map<number, number>();
    const handoutMap = new Map<number, number>();
    const rumorMap = new Map<number, number>();

    // Characters & NPCs
    for (const { raw: r, data } of validateRows(ImportSchemas.character, bundle.characters)) {
      const id = rowId(r);
      const created = tx.insert(characters).values({ ...data, campaignId } as never).returning().all()[0] as { id: number };
      if (id !== null) charMap.set(id, created.id);
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.characterResource, bundle.characterResources)) {
      const characterId = charMap.get(Number(r.characterId));
      if (characterId) tx.insert(characterResources).values({ ...data, characterId } as never).run();
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.npc, bundle.npcs)) {
      const id = rowId(r);
      const created = tx.insert(npcs).values({ ...data, campaignId } as never).returning().all()[0] as { id: number };
      if (id !== null) npcMap.set(id, created.id);
    }

    // Locations (two passes for self-referencing parent)
    const locRows = validateRows(ImportSchemas.location, bundle.locations);
    for (const { raw: r, data } of locRows) {
      const id = rowId(r);
      const created = tx.insert(locations).values({ ...data, campaignId, parentLocationId: null } as never).returning().all()[0] as { id: number };
      if (id !== null) locMap.set(id, created.id);
    }
    for (const { raw: r } of locRows) {
      const id = rowId(r);
      const parent = Number(r.parentLocationId);
      if (id !== null && locMap.has(parent)) {
        tx.update(locations)
          .set({ parentLocationId: locMap.get(parent)! })
          .where(eq(locations.id, locMap.get(id)!))
          .run();
      }
    }

    // Owner-scoped: spells, slots, inventory
    const remapOwner = (r: AnyRow) =>
      (r.ownerType === "npc" ? npcMap : charMap).get(Number(r.ownerId));
    for (const { raw: r, data } of validateRows(ImportSchemas.spell, bundle.spells)) {
      const ownerId = remapOwner(r);
      if (ownerId) tx.insert(spells).values({ ...data, ownerId } as never).run();
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.spellSlot, bundle.spellSlots)) {
      const ownerId = remapOwner(r);
      if (ownerId) tx.insert(spellSlots).values({ ...data, ownerId } as never).run();
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.inventory, bundle.inventoryItems)) {
      const ownerId = remapOwner(r);
      if (ownerId) tx.insert(inventoryItems).values({ ...data, ownerId } as never).run();
    }

    // Encounters & participants
    for (const { raw: r, data } of validateRows(ImportSchemas.encounter, bundle.encounters)) {
      const id = rowId(r);
      const plan = remapPlan(data.plan ?? null, charMap, npcMap);
      const created = tx.insert(encounters).values({ ...data, plan, campaignId } as never).returning().all()[0] as { id: number };
      if (id !== null) encMap.set(id, created.id);
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.participant, bundle.combatParticipants)) {
      const encounterId = encMap.get(Number(r.encounterId));
      if (!encounterId) continue;
      const entityId =
        data.entityType === "npc"
          ? npcMap.get(Number(r.entityId)) ?? null
          : data.entityType === "character"
            ? charMap.get(Number(r.entityId)) ?? null
            : null;
      const id = rowId(r);
      const created = tx
        .insert(combatParticipants)
        .values({ ...data, encounterId, entityId } as never)
        .returning()
        .all()[0] as { id: number };
      if (id !== null) participantMap.set(id, created.id);
    }

    // Shops & items
    for (const { raw: r, data } of validateRows(ImportSchemas.shop, bundle.shops)) {
      const id = rowId(r);
      const created = tx
        .insert(shops)
        .values({
          ...data,
          campaignId,
          locationId: locMap.get(Number(r.locationId)) ?? null,
          ownerNpcId: npcMap.get(Number(r.ownerNpcId)) ?? null,
        } as never)
        .returning()
        .all()[0] as { id: number };
      if (id !== null) shopMap.set(id, created.id);
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.shopItem, bundle.shopItems)) {
      const shopId = shopMap.get(Number(r.shopId));
      if (shopId) tx.insert(shopItems).values({ ...data, shopId } as never).run();
    }

    // Story, factions, calendar, roll tables, sessions, notes
    for (const { raw: r, data } of validateRows(ImportSchemas.story, bundle.storyEvents)) {
      tx.insert(storyEvents).values({
        ...data,
        campaignId,
        linkedNpcIds: mapIds(r.linkedNpcIds, npcMap),
        linkedLocationIds: mapIds(r.linkedLocationIds, locMap),
      } as never).run();
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.faction, bundle.factions)) {
      const id = rowId(r);
      const created = tx.insert(factions).values({
        ...data,
        campaignId,
        keyNpcIds: mapIds(r.keyNpcIds, npcMap),
      } as never).returning().all()[0] as { id: number };
      if (id !== null) factionMap.set(id, created.id);
    }
    for (const { data } of validateRows(ImportSchemas.calendar, bundle.calendarEvents)) {
      tx.insert(calendarEvents).values({ ...data, campaignId } as never).run();
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.rollTable, bundle.rollTables)) {
      tx.insert(rollTables).values({
        ...data,
        campaignId,
        locationId: locMap.get(Number(r.locationId)) ?? null,
      } as never).run();
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.session, bundle.sessionPreps)) {
      tx.insert(sessionPreps).values({
        ...data,
        campaignId,
        plannedEncounters: mapIds(r.plannedEncounters, encMap),
        plannedNpcs: mapIds(r.plannedNpcs, npcMap),
      } as never).run();
    }
    for (const { data } of validateRows(ImportSchemas.note, bundle.notes)) {
      tx.insert(notes).values({ ...data, campaignId } as never).run();
    }

    // Quests, magic items, handouts, rumors, relationships, combat logs
    for (const { raw: r, data } of validateRows(ImportSchemas.quest, bundle.quests)) {
      const id = rowId(r);
      const created = tx.insert(quests).values({
        ...data,
        campaignId,
        linkedNpcIds: mapIds(r.linkedNpcIds, npcMap),
        linkedLocationIds: mapIds(r.linkedLocationIds, locMap),
      } as never).returning().all()[0] as { id: number };
      if (id !== null) questMap.set(id, created.id);
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.magicItem, bundle.magicItems)) {
      tx.insert(magicItems).values({
        ...data,
        campaignId,
        characterId: charMap.get(Number(r.characterId)) ?? null,
      } as never).run();
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.handout, bundle.handouts)) {
      const id = rowId(r);
      const created = tx.insert(handouts).values({ ...data, campaignId } as never).returning().all()[0] as { id: number };
      if (id !== null) handoutMap.set(id, created.id);
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.rumor, bundle.rumors)) {
      const id = rowId(r);
      const created = tx.insert(rumors).values({
        ...data,
        campaignId,
        sourceLocationId: locMap.get(Number(r.sourceLocationId)) ?? null,
        sourceNpcId: npcMap.get(Number(r.sourceNpcId)) ?? null,
      } as never).returning().all()[0] as { id: number };
      if (id !== null) rumorMap.set(id, created.id);
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.relationship, bundle.npcRelationships)) {
      const sourceNpcId = npcMap.get(Number(r.sourceNpcId));
      const targetNpcId = npcMap.get(Number(r.targetNpcId));
      if (!sourceNpcId || !targetNpcId) continue;
      tx.insert(npcRelationships).values({
        ...data,
        campaignId,
        sourceNpcId,
        targetNpcId,
      } as never).run();
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.combatLog, bundle.combatLogEntries)) {
      const encounterId = encMap.get(Number(r.encounterId));
      if (!encounterId) continue;
      tx.insert(combatLogEntries).values({ ...data, encounterId } as never).run();
    }

    // Battle maps. Tokens carry participant ids, which all changed on import —
    // a token whose combatant didn't come across keeps its position but loses
    // the link, rather than pointing at somebody else's HP bar.
    for (const { raw: r, data } of validateRows(ImportSchemas.battleMap, bundle.battleMaps)) {
      const tokens = (Array.isArray(data.tokens) ? data.tokens : []).map((token) => {
        const t = token as BattleToken;
        if (t.participantId === undefined) return t;
        const mapped = participantMap.get(t.participantId);
        return mapped ? { ...t, participantId: mapped } : { ...t, participantId: undefined };
      });
      tx.insert(battleMaps).values({
        ...data,
        campaignId,
        tokens,
        encounterId: encMap.get(Number(r.encounterId)) ?? null,
      } as never).run();
    }

    // Sound assets, then the soundscapes that point at them. A number key goes
    // to the first one that claims it, should a file have been edited by hand.
    const hotkeysTaken = new Set<string>();
    const takeHotkey = (raw: AnyRow): string | null => {
      const key = soundHotkeySchema.safeParse(raw.hotkey);
      if (!key.success || hotkeysTaken.has(key.data)) return null;
      hotkeysTaken.add(key.data);
      return key.data;
    };
    for (const { raw: r, data } of validateRows(ImportSchemas.soundAsset, bundle.soundAssets)) {
      const id = rowId(r);
      const created = tx
        .insert(soundAssets)
        .values({ ...data, campaignId, hotkey: takeHotkey(r) } as never)
        .returning()
        .all()[0] as { id: number };
      if (id !== null) soundAssetMap.set(id, created.id);
    }
    for (const { raw: r, data } of validateRows(ImportSchemas.soundscape, bundle.soundscapes)) {
      const tracks = data.tracks
        .map((t) => {
          const soundAssetId = soundAssetMap.get(t.soundAssetId);
          return soundAssetId ? { ...t, soundAssetId } : null;
        })
        .filter((t): t is SoundscapeTrack => t !== null);
      tx.insert(soundscapes).values({ ...data, campaignId, tracks, hotkey: takeHotkey(r) } as never).run();
    }
    // 1.5: how the mixer was left. Older files have none.
    const mixer = mixerStateSchema.safeParse(bundle.soundpadMixer);
    if (mixer.success) {
      const { music, ambience, sfx } = mixer.data;
      const remap = (c: typeof music) => ({ ...c, assetId: soundAssetMap.get(c.assetId ?? 0) ?? null });
      tx.insert(soundpadMixers)
        .values({ campaignId, state: { music: remap(music), ambience: remap(ambience), sfx } })
        .run();
    }

    // Mind maps. Node entity links are remapped; a link to something that
    // didn't come across is dropped so it can't resolve to an unrelated row.
    const mindMapLinkMaps: Record<string, Map<number, number>> = {
      npc: npcMap,
      location: locMap,
      quest: questMap,
      faction: factionMap,
      character: charMap,
    };
    for (const { data } of validateRows(ImportSchemas.mindMap, bundle.mindMaps)) {
      const nodes: MindMapNode[] = data.nodes.map((node) => {
        if (!node.linkType || node.linkId === undefined) return node as MindMapNode;
        const mapped = mindMapLinkMaps[node.linkType]?.get(node.linkId);
        return (mapped
          ? { ...node, linkId: mapped }
          : { ...node, linkType: undefined, linkId: undefined }) as MindMapNode;
      });
      tx.insert(mindMaps).values({ ...data, campaignId, nodes } as never).run();
    }

    // Homebrew libraries
    for (const { data } of validateRows(ImportSchemas.homebrewSpell, bundle.homebrewSpells)) {
      tx.insert(homebrewSpells).values({ ...data, campaignId } as never).run();
    }
    for (const { data } of validateRows(ImportSchemas.homebrewFeat, bundle.homebrewFeats)) {
      tx.insert(homebrewFeats).values({ ...data, campaignId } as never).run();
    }
    for (const { data } of validateRows(ImportSchemas.document, bundle.documents)) {
      tx.insert(documents).values({ ...data, campaignId } as never).run();
    }
    for (const { data } of validateRows(ImportSchemas.clock, bundle.clocks)) {
      tx.insert(clocks).values({ ...data, campaignId } as never).run();
    }
    // One list per generator field: a hand-edited file with duplicates keeps the first.
    const seenLists = new Set<string>();
    for (const { data } of validateRows(ImportSchemas.generatorList, bundle.generatorLists)) {
      const key = `${data.generatorId}/${data.fieldKey}`;
      if (seenLists.has(key)) continue;
      seenLists.add(key);
      tx.insert(generatorLists).values({ ...data, campaignId } as never).run();
    }
    for (const { data } of validateRows(ImportSchemas.savedRoll, bundle.savedRolls)) {
      tx.insert(savedRolls).values({ ...data, campaignId } as never).run();
    }

    // Atlas: categories, then maps (two passes for the self-referencing
    // parent), then markers. A marker's record link is remapped by its type; a
    // link to something that didn't come across is dropped.
    const atlasCategoryMap = new Map<number, number>();
    const atlasMapMap = new Map<number, number>();
    for (const { raw: r, data } of validateRows(ImportSchemas.atlasCategory, bundle.atlasCategories)) {
      const id = rowId(r);
      const created = tx.insert(atlasCategories).values({ ...data, campaignId } as never).returning().all()[0] as { id: number };
      if (id !== null) atlasCategoryMap.set(id, created.id);
    }
    const atlasMapRows = validateRows(ImportSchemas.atlasMap, bundle.atlasMaps);
    for (const { raw: r, data } of atlasMapRows) {
      const id = rowId(r);
      const created = tx
        .insert(atlasMaps)
        .values({
          ...data,
          campaignId,
          parentMapId: null,
          sourceLocationId: locMap.get(Number(r.sourceLocationId)) ?? null,
          revealedAt: data.revealToPlayers ? new Date() : null,
        } as never)
        .returning()
        .all()[0] as { id: number };
      if (id !== null) atlasMapMap.set(id, created.id);
    }
    for (const { raw: r } of atlasMapRows) {
      const id = rowId(r);
      const parent = Number(r.parentMapId);
      if (id !== null && atlasMapMap.has(parent)) {
        tx.update(atlasMaps)
          .set({ parentMapId: atlasMapMap.get(parent)! })
          .where(eq(atlasMaps.id, atlasMapMap.get(id)!))
          .run();
      }
    }
    const atlasLinkMaps: Record<AtlasLinkType, Map<number, number>> = {
      location: locMap,
      npc: npcMap,
      quest: questMap,
      shop: shopMap,
      faction: factionMap,
      handout: handoutMap,
      rumor: rumorMap,
    };
    for (const { raw: r, data } of validateRows(ImportSchemas.atlasMarker, bundle.atlasMarkers)) {
      const mapId = atlasMapMap.get(Number(r.mapId));
      if (!mapId) continue;
      const linkId = data.linkType ? atlasLinkMaps[data.linkType].get(Number(r.linkId)) ?? null : null;
      tx.insert(atlasMarkers).values({
        ...data,
        mapId,
        categoryId: atlasCategoryMap.get(Number(r.categoryId)) ?? null,
        portalMapId: atlasMapMap.get(Number(r.portalMapId)) ?? null,
        linkType: linkId ? data.linkType : null,
        linkId,
      } as never).run();
    }

    return campaignId;
  });
}
