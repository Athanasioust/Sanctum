import {
  integer,
  sqliteTable,
  text,
  real,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import type { ConditionEntry } from "@/lib/conditions";
import { ATLAS_LINK_TYPES } from "../lib/atlas/link-types";

/* -------------------------------------------------------------------------- */
/*  Shared JSON shapes                                                         */
/* -------------------------------------------------------------------------- */

export type CustomCalendarConfig = {
  months: { name: string; days: number }[];
  weekdays?: string[];
  yearLabel?: string;
  yearOne?: number;
};

export type FeatureEntry = { name: string; description: string; source?: string };
export type FeatEntry = { name: string; description: string };
export type MulticlassEntry = { className: string; subclass?: string; level: number };
export type MapPin = {
  id: string;
  x: number;
  y: number;
  label: string;
  description?: string;
  color?: string;
};
export type GridCell = {
  type: string;
  label?: string;
  color?: string;
};
export type GridData = {
  cols: number;
  rows: number;
  cellSize: number;
  cells: (GridCell | null)[];
};
/**
 * A battle-map token. `x`/`y` are grid cell coordinates (not pixels) so tokens
 * keep their place when the grid size changes. `participantId` links the token
 * to a row in `combat_participants` so HP and conditions stay in sync.
 */
export type BattleToken = {
  id: string;
  participantId?: number;
  label: string;
  x: number;
  y: number;
  color: string;
  /** Token footprint in cells: 1 = Medium, 2 = Large, 3 = Huge. */
  sizeCells: number;
  /**
   * Token art. When unset the map falls back to the linked combatant's
   * character/NPC portrait, then to a plain coloured disc.
   */
  imageUrl?: string;
  /** Kept off the player view until the DM reveals it. */
  hidden?: boolean;
  /**
   * The DM has handed this token to a player, who may drag it from the player
   * view (when player moves are switched on). `controllerName` is who.
   */
  playerControllable?: boolean;
  controllerName?: string;
};

/** Area-of-effect templates and freehand marks the DM draws on the map. */
export type MapAnnotation = {
  id: string;
  kind: "cone" | "circle" | "line" | "cube" | "freehand" | "arrow" | "text";
  color: string;
  /** Anchor point in cell coordinates (unused by freehand/arrow). */
  x: number;
  y: number;
  /** Degrees clockwise from east, for cones, lines and cubes. */
  rotation?: number;
  /** Template size in feet — radius, cone length, line length or cube side. */
  sizeFt?: number;
  /** Line width in feet; lines only. */
  widthFt?: number;
  /** Flat [x1,y1,x2,y2,…] cell coordinates for freehand strokes and arrows. */
  points?: number[];
  /** Text content; text annotations only. */
  text?: string;
};

/**
 * Fog of war as a boolean cell mask. Its dimensions are stored alongside the
 * mask so a map resize can be detected and the fog rebuilt rather than smeared.
 */
export type FogData = {
  cols: number;
  rows: number;
  /** One entry per cell, row-major. True = revealed to players. */
  revealed: boolean[];
};

/**
 * Where tokens have moved during the current combat round, DM-side only.
 * `paths` holds, per token id, a short flat [x0,y0,x1,y1,…] polyline in cells:
 * the token's position at the start of the round, then each place it was
 * dropped. Recorded by the server whenever tokens move (see
 * `src/lib/battle-map-trails.ts`) and started afresh when the round changes.
 */
export type MovementTrails = {
  encounterId: number;
  round: number;
  paths: Record<string, number[]>;
};

/**
 * A planned encounter, saved from the Encounter Builder: who it was planned
 * for, what it pits them against, and what the builder rated it. Ids are kept
 * to re-link the plan to the campaign's characters and monsters, but every
 * entry also carries its own name/level/CR, so the plan still reads correctly
 * after a character levels up, a monster is deleted, or a campaign import.
 */
export type EncounterPlan = {
  ruleset: "2024" | "2014";
  party: { characterId?: number; name: string; level: number }[];
  /** "N players at level X" rows that aren't campaign characters. */
  extraParty: { count: number; level: number }[];
  monsters: { npcId?: number; name: string; cr: string; xp: number; count: number }[];
  difficulty: string;
  totalXp: number;
};

export type RollTableEntry = { weight: number; result: string };
export type PlotPoint = { text: string; checked: boolean };
export type StatBlockAction = { name: string; description: string };
export type Currency = { pp: number; gp: number; ep: number; sp: number; cp: number };
export type SubObjective = { text: string; checked: boolean };

/* -------------------------------------------------------------------------- */
/*  Reusable column helpers                                                    */
/* -------------------------------------------------------------------------- */

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date()),
};

const abilityScores = {
  str: integer("str").notNull().default(10),
  dex: integer("dex").notNull().default(10),
  con: integer("con").notNull().default(10),
  int: integer("int").notNull().default(10),
  wis: integer("wis").notNull().default(10),
  cha: integer("cha").notNull().default(10),
};

const ownerType = ["character", "npc"] as const;

/**
 * Where a piece of content came from. Empty means "as it shipped" (SRD seed or
 * plain hand entry); "homebrew" marks content the DM authored in the homebrew
 * tools, so it can be badged, filtered and exported separately.
 */
const source = text("source").notNull().default("");

/* -------------------------------------------------------------------------- */
/*  Campaigns                                                                  */
/* -------------------------------------------------------------------------- */

export const campaigns = sqliteTable("campaigns", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  setting: text("setting").notNull().default(""),
  inWorldCalendarType: text("in_world_calendar_type", {
    enum: ["real", "custom"],
  })
    .notNull()
    .default("real"),
  customCalendarConfig: text("custom_calendar_config", {
    mode: "json",
  }).$type<CustomCalendarConfig | null>(),
  currentInWorldDate: text("current_in_world_date"),
  /**
   * Source books this table plays with, by `SOURCE_BOOKS` key (plus any
   * homebrew book names typed in settings). Empty means "allow everything".
   */
  rulebooks: text("rulebooks", { mode: "json" })
    .notNull()
    // Must be a real array, not the string "[]" — a json-mode column encodes
    // whatever it is given, so a string default lands in the row as '"[]"' and
    // reads back as a string, breaking every `rulebooks.some(...)` caller.
    .default([])
    .$type<string[]>(),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Characters (Player Characters)                                             */
/* -------------------------------------------------------------------------- */

export const characters = sqliteTable("characters", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  race: text("race").notNull().default(""),
  class: text("class").notNull().default(""),
  subclass: text("subclass").notNull().default(""),
  level: integer("level").notNull().default(1),
  background: text("background").notNull().default(""),
  alignment: text("alignment").notNull().default(""),

  experiencePoints: integer("experience_points").notNull().default(0),
  proficiencyBonus: integer("proficiency_bonus").notNull().default(2),

  ...abilityScores,

  hpMax: integer("hp_max").notNull().default(0),
  hpCurrent: integer("hp_current").notNull().default(0),
  hpTemp: integer("hp_temp").notNull().default(0),

  armorClass: integer("armor_class").notNull().default(10),
  speed: integer("speed").notNull().default(30),
  initiativeBonus: integer("initiative_bonus").notNull().default(0),
  initiative: integer("initiative").notNull().default(0),
  passivePerception: integer("passive_perception").notNull().default(10),
  /** Darkvision range in feet; 0 = none. */
  darkvision: integer("darkvision").notNull().default(0),

  savingThrowProficiencies: text("saving_throw_proficiencies", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  skillProficiencies: text("skill_proficiencies", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),

  deathSaveSuccesses: integer("death_save_successes").notNull().default(0),
  deathSaveFailures: integer("death_save_failures").notNull().default(0),

  resistances: text("resistances", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  immunities: text("immunities", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  vulnerabilities: text("vulnerabilities", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),

  languages: text("languages", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),

  featuresAndTraits: text("features_and_traits", { mode: "json" })
    .notNull()
    .$type<FeatureEntry[]>()
    .$defaultFn(() => []),

  ideals: text("ideals").notNull().default(""),
  bonds: text("bonds").notNull().default(""),
  flaws: text("flaws").notNull().default(""),
  personalityTraits: text("personality_traits").notNull().default(""),
  /** Free-text background story, separate from the background name above. */
  backstory: text("backstory").notNull().default(""),

  feats: text("feats", { mode: "json" })
    .notNull()
    .$type<FeatEntry[]>()
    .$defaultFn(() => []),
  multiclassInfo: text("multiclass_info", { mode: "json" })
    .notNull()
    .$type<MulticlassEntry[]>()
    .$defaultFn(() => []),

  conditions: text("conditions", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  exhaustionLevel: integer("exhaustion_level").notNull().default(0),

  // Feature 4: Currency tracking (PP/GP/EP/SP/CP)
  currency: text("currency", { mode: "json" })
    .notNull()
    .default({ pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 })
    .$type<Currency>(),

  /**
   * 2024 weapon mastery properties this character has chosen.
   *
   * Uses a real SQL `.default([])` rather than `$defaultFn`: this column is
   * added to an existing table, and SQLite refuses to ADD a NOT NULL column
   * that has no default. The default must be an actual array — a json-mode
   * column encodes whatever it is given, so the string "[]" would land in the
   * row as '"[]"' and read back as a string.
   */
  weaponMasteries: text("weapon_masteries", { mode: "json" })
    .notNull()
    .default([])
    .$type<string[]>(),

  // Feature 5: Rest mechanics — hit dice pool
  hitDiceTotal: integer("hit_dice_total").notNull().default(0),
  hitDiceUsed: integer("hit_dice_used").notNull().default(0),

  notes: text("notes").notNull().default(""),
  /** Uploaded portrait; also the battle-map token art for this character. */
  portraitUrl: text("portrait_url"),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Character resources (limited-use abilities)                                */
/* -------------------------------------------------------------------------- */

/** When a limited-use ability comes back. "other" is restored by hand. */
export const RESOURCE_RECHARGES = ["short", "long", "dawn", "other"] as const;
export type ResourceRecharge = (typeof RESOURCE_RECHARGES)[number];

/**
 * Channel Divinity, Second Wind, Bardic Inspiration… — anything with uses
 * that isn't a spell slot. Rests restore them according to `recharge`.
 */
export const characterResources = sqliteTable("character_resources", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  characterId: integer("character_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  max: integer("max").notNull().default(1),
  used: integer("used").notNull().default(0),
  recharge: text("recharge", { enum: RESOURCE_RECHARGES }).notNull().default("long"),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Spells                                                                     */
/* -------------------------------------------------------------------------- */

export const spells = sqliteTable("spells", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerId: integer("owner_id").notNull(),
  ownerType: text("owner_type", { enum: ownerType }).notNull(),
  name: text("name").notNull(),
  level: integer("level").notNull().default(0),
  school: text("school").notNull().default(""),
  castingTime: text("casting_time").notNull().default(""),
  range: text("range").notNull().default(""),
  components: text("components").notNull().default(""),
  duration: text("duration").notNull().default(""),
  description: text("description").notNull().default(""),
  isPrepared: integer("is_prepared", { mode: "boolean" }).notNull().default(false),
  isConcentration: integer("is_concentration", { mode: "boolean" })
    .notNull()
    .default(false),
  source,
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Spell Slots                                                                */
/* -------------------------------------------------------------------------- */

export const spellSlots = sqliteTable("spell_slots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerId: integer("owner_id").notNull(),
  ownerType: text("owner_type", { enum: ownerType }).notNull(),
  slotLevel: integer("slot_level").notNull(),
  total: integer("total").notNull().default(0),
  used: integer("used").notNull().default(0),
});

/* -------------------------------------------------------------------------- */
/*  Inventory Items                                                            */
/* -------------------------------------------------------------------------- */

export const inventoryItems = sqliteTable("inventory_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerId: integer("owner_id").notNull(),
  ownerType: text("owner_type", { enum: ownerType }).notNull(),
  name: text("name").notNull(),
  quantity: integer("quantity").notNull().default(1),
  weight: real("weight").notNull().default(0),
  description: text("description").notNull().default(""),
  isEquipped: integer("is_equipped", { mode: "boolean" }).notNull().default(false),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  NPCs & Monsters                                                            */
/* -------------------------------------------------------------------------- */

export const npcs = sqliteTable("npcs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: text("type", { enum: ["npc", "monster"] }).notNull().default("npc"),
  race: text("race").notNull().default(""),
  class: text("class").notNull().default(""),

  size: text("size").notNull().default("Medium"),
  alignment: text("alignment").notNull().default(""),
  challengeRating: text("challenge_rating").notNull().default(""),
  experiencePoints: integer("experience_points").notNull().default(0),

  ...abilityScores,

  hpMax: integer("hp_max").notNull().default(0),
  hpCurrent: integer("hp_current").notNull().default(0),
  armorClass: integer("armor_class").notNull().default(10),
  speed: text("speed").notNull().default("30 ft."),

  savingThrowProficiencies: text("saving_throw_proficiencies", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  skillProficiencies: text("skill_proficiencies", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),

  resistances: text("resistances", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  immunities: text("immunities", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  vulnerabilities: text("vulnerabilities", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),

  senses: text("senses", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  languages: text("languages", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),

  traits: text("traits", { mode: "json" })
    .notNull()
    .$type<StatBlockAction[]>()
    .$defaultFn(() => []),
  actions: text("actions", { mode: "json" })
    .notNull()
    .$type<StatBlockAction[]>()
    .$defaultFn(() => []),
  reactions: text("reactions", { mode: "json" })
    .notNull()
    .$type<StatBlockAction[]>()
    .$defaultFn(() => []),
  legendaryActions: text("legendary_actions", { mode: "json" })
    .notNull()
    .$type<StatBlockAction[]>()
    .$defaultFn(() => []),
  lairActions: text("lair_actions", { mode: "json" })
    .notNull()
    .$type<StatBlockAction[]>()
    .$defaultFn(() => []),

  conditions: text("conditions", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  exhaustionLevel: integer("exhaustion_level").notNull().default(0),

  isTemplate: integer("is_template", { mode: "boolean" }).notNull().default(false),
  source,
  notes: text("notes").notNull().default(""),
  /** Uploaded portrait; also the battle-map token art for this creature. */
  portraitUrl: text("portrait_url"),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  NPC Relationships (Feature 12)                                             */
/* -------------------------------------------------------------------------- */

export const npcRelationships = sqliteTable("npc_relationships", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  sourceNpcId: integer("source_npc_id")
    .notNull()
    .references(() => npcs.id, { onDelete: "cascade" }),
  targetNpcId: integer("target_npc_id")
    .notNull()
    .references(() => npcs.id, { onDelete: "cascade" }),
  relationshipType: text("relationship_type").notNull().default("ally"),
  description: text("description").notNull().default(""),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Combat Encounters                                                          */
/* -------------------------------------------------------------------------- */

export const encounters = sqliteTable("encounters", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  status: text("status", { enum: ["active", "completed"] })
    .notNull()
    .default("active"),
  /**
   * A saved encounter: a prepared fight kept for reuse, never run itself.
   * "Start" clones it into a fresh live encounter. Kept with status
   * "completed" too, so nothing that only checks status mistakes it for the
   * fight in progress.
   */
  isTemplate: integer("is_template", { mode: "boolean" }).notNull().default(false),
  roundNumber: integer("round_number").notNull().default(1),
  currentTurnIndex: integer("current_turn_index").notNull().default(0),
  /**
   * True while initiative sits on the "Lair Actions (20)" row. That row isn't a
   * participant, so `currentTurnIndex` keeps pointing at whoever acts next.
   */
  lairTurnActive: integer("lair_turn_active", { mode: "boolean" })
    .notNull()
    .default(false),
  /**
   * The Encounter Builder's plan, for an encounter planned there. A saved one
   * has had it since 1.4; since 1.5 a live fight keeps it too, so the tracker
   * can rate the fight by the plan's rules and extra players.
   */
  plan: text("plan", { mode: "json" }).$type<EncounterPlan | null>(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
});

/* -------------------------------------------------------------------------- */
/*  Combat Participants                                                        */
/* -------------------------------------------------------------------------- */

export const combatParticipants = sqliteTable("combat_participants", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  encounterId: integer("encounter_id")
    .notNull()
    .references(() => encounters.id, { onDelete: "cascade" }),
  entityId: integer("entity_id"),
  entityType: text("entity_type", { enum: ["character", "npc"] }),
  name: text("name").notNull(),
  initiativeRoll: integer("initiative_roll"),
  initiativeTotal: integer("initiative_total").notNull().default(0),
  // Per-combatant initiative modifier (DEX mod for monsters, seeded on add).
  // "Roll initiative" rolls d20 + this for NPCs/monsters; players type their own.
  initiativeMod: integer("initiative_mod").notNull().default(0),
  hpCurrent: integer("hp_current").notNull().default(0),
  hpMax: integer("hp_max").notNull().default(0),
  hpTemp: integer("hp_temp").notNull().default(0),
  armorClass: integer("armor_class").notNull().default(10),
  /** Plain names, or names with a countdown — see src/lib/conditions.ts. */
  conditions: text("conditions", { mode: "json" })
    .notNull()
    .$type<ConditionEntry[]>()
    .$defaultFn(() => []),
  exhaustionLevel: integer("exhaustion_level").notNull().default(0),
  deathSaveSuccesses: integer("death_save_successes").notNull().default(0),
  deathSaveFailures: integer("death_save_failures").notNull().default(0),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  turnOrder: integer("turn_order").notNull().default(0),
  // Feature 11: Concentration tracking
  concentrationSpell: text("concentration_spell"),
  /** Legendary actions per round (0 = none) and how many are spent. */
  legendaryActionsMax: integer("legendary_actions_max").notNull().default(0),
  legendaryActionsUsed: integer("legendary_actions_used").notNull().default(0),
  /** Puts a "Lair Actions (initiative 20)" row into every round. */
  hasLairAction: integer("has_lair_action", { mode: "boolean" }).notNull().default(false),
  /** Whether this round's reaction is still unspent; resets on its turn. */
  reactionAvailable: integer("reaction_available", { mode: "boolean" })
    .notNull()
    .default(true),
  /**
   * Whether this combatant has taken its turn this round. Set when initiative
   * moves past it (or by hand), cleared when a new round starts.
   */
  hasActed: integer("has_acted", { mode: "boolean" }).notNull().default(false),
  /**
   * Minion groups: members share an id here (and one initiative), so the
   * tracker shows them as a single "5× Goblin" row that takes one turn.
   */
  groupId: text("group_id"),
  /** The group's display name — the creature name it was added under. */
  groupLabel: text("group_label"),
  /**
   * Whether players may see this combatant's real name. Monsters start hidden
   * and the player view shows a generic label instead; player characters are
   * always shown by name whatever this says.
   */
  nameRevealed: integer("name_revealed", { mode: "boolean" }).notNull().default(false),
  /**
   * XP this creature adds to the fight's difficulty, set by the Encounter
   * Builder. It is the only record of it for a monster planned by CR alone,
   * which has no stat block to look up. Null on everything added by other means.
   */
  xp: integer("xp"),
});

/* -------------------------------------------------------------------------- */
/*  Combat Log Entries (Feature 15)                                           */
/* -------------------------------------------------------------------------- */

export const combatLogEntries = sqliteTable("combat_log_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  encounterId: integer("encounter_id")
    .notNull()
    .references(() => encounters.id, { onDelete: "cascade" }),
  round: integer("round").notNull().default(1),
  actorName: text("actor_name").notNull().default(""),
  action: text("action").notNull().default(""),
  details: text("details").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/* -------------------------------------------------------------------------- */
/*  Documents (reference PDFs)                                                 */
/* -------------------------------------------------------------------------- */

export const documents = sqliteTable("documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  url: text("url").notNull(),
  /** Size in bytes, shown in the list so a DM can spot the huge ones. */
  fileSize: integer("file_size").notNull().default(0),
  notes: text("notes").notNull().default(""),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Homebrew libraries                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Campaign-level spell and feat libraries the DM authors.
 *
 * Monsters and magic items already have campaign-scoped homes (`npcs` with
 * `isTemplate`, and `magic_items`) and are marked homebrew with their `source`
 * column. Spells and feats had no campaign-level home — `spells` rows belong to
 * one character or NPC, and feats live in a character's JSON — so these two
 * tables are the library those pickers draw from.
 */
export const homebrewSpells = sqliteTable("homebrew_spells", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  level: integer("level").notNull().default(0),
  school: text("school").notNull().default(""),
  castingTime: text("casting_time").notNull().default(""),
  range: text("range").notNull().default(""),
  components: text("components").notNull().default(""),
  duration: text("duration").notNull().default(""),
  description: text("description").notNull().default(""),
  isConcentration: integer("is_concentration", { mode: "boolean" })
    .notNull()
    .default(false),
  /** Classes that can take it, so the picker can hint at who it's for. */
  classes: text("classes", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .$defaultFn(() => []),
  ...timestamps,
});

export const homebrewFeats = sqliteTable("homebrew_feats", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  prerequisite: text("prerequisite").notNull().default(""),
  description: text("description").notNull().default(""),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Mind Map                                                                   */
/* -------------------------------------------------------------------------- */

/** Entity kinds a mind-map node can point at, so plotting links back to prep. */
export const MIND_MAP_LINK_TYPES = [
  "npc",
  "location",
  "quest",
  "faction",
  "character",
] as const;
export type MindMapLinkType = (typeof MIND_MAP_LINK_TYPES)[number];

export type MindMapNode = {
  id: string;
  x: number;
  y: number;
  title: string;
  /** Markdown, rendered with the same safe renderer as notes. */
  body: string;
  color: string;
  linkType?: MindMapLinkType;
  linkId?: number;
};

export type MindMapEdge = {
  id: string;
  source: string;
  target: string;
  label?: string;
  color?: string;
};

export const mindMaps = sqliteTable("mind_maps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  nodes: text("nodes", { mode: "json" })
    .notNull()
    .$type<MindMapNode[]>()
    .$defaultFn(() => []),
  edges: text("edges", { mode: "json" })
    .notNull()
    .$type<MindMapEdge[]>()
    .$defaultFn(() => []),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Soundpad                                                                   */
/* -------------------------------------------------------------------------- */

/** The three mixer channels. Music and ambience loop; SFX are one-shots. */
export const SOUND_CATEGORIES = ["music", "ambience", "sfx"] as const;
export type SoundCategory = (typeof SOUND_CATEGORIES)[number];

/** One channel's setting inside a saved soundscape. */
export type SoundscapeTrack = {
  category: SoundCategory;
  soundAssetId: number;
  volume: number;
};

export const soundAssets = sqliteTable("sound_assets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: text("category", { enum: SOUND_CATEGORIES }).notNull().default("ambience"),
  url: text("url").notNull(),
  /** Number key ("1" to "9", "0") that plays it. One owner per key in a campaign. */
  hotkey: text("hotkey"),
  ...timestamps,
});

/** A named set of channel assignments — "Tavern", "Boss fight". */
export const soundscapes = sqliteTable("soundscapes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  tracks: text("tracks", { mode: "json" })
    .notNull()
    .$type<SoundscapeTrack[]>()
    .$defaultFn(() => []),
  /** Number key that loads it; shares the keys with `soundAssets.hotkey`. */
  hotkey: text("hotkey"),
  ...timestamps,
});

/** How a campaign's soundpad was left: volumes and loaded tracks. */
export type MixerState = {
  music: { assetId: number | null; volume: number };
  ambience: { assetId: number | null; volume: number };
  sfx: { volume: number };
};

export const soundpadMixers = sqliteTable("soundpad_mixers", {
  campaignId: integer("campaign_id")
    .primaryKey()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  state: text("state", { mode: "json" }).notNull().$type<MixerState>(),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Battle Maps                                                                */
/* -------------------------------------------------------------------------- */

export const battleMaps = sqliteTable("battle_maps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  imageUrl: text("image_url"),
  /** Cell size in screen pixels. */
  gridSize: integer("grid_size").notNull().default(70),
  gridCols: integer("grid_cols").notNull().default(20),
  gridRows: integer("grid_rows").notNull().default(15),
  /** Feet represented by one cell — 5 ft in almost every game. */
  feetPerCell: integer("feet_per_cell").notNull().default(5),
  /** "5-10-5" (DMG variant) or "5-5-5" (PHB default) diagonal counting. */
  diagonalRule: text("diagonal_rule", { enum: ["5-10-5", "5-5-5"] })
    .notNull()
    .default("5-10-5"),

  tokens: text("tokens", { mode: "json" })
    .notNull()
    .$type<BattleToken[]>()
    .$defaultFn(() => []),
  annotations: text("annotations", { mode: "json" })
    .notNull()
    .$type<MapAnnotation[]>()
    .$defaultFn(() => []),
  fog: text("fog", { mode: "json" }).$type<FogData | null>(),
  fogEnabled: integer("fog_enabled", { mode: "boolean" }).notNull().default(false),

  /** When set, the player view renders this map with fog applied. */
  revealToPlayers: integer("reveal_to_players", { mode: "boolean" })
    .notNull()
    .default(false),
  /** The live encounter whose participants become tokens. */
  encounterId: integer("encounter_id").references(() => encounters.id, {
    onDelete: "set null",
  }),
  /**
   * The DM-only layer: marks, notes and pins drawn only on the DM's canvas.
   * Never part of the player payload (`src/lib/screen/state.ts` copies the
   * fields players may see by name), nor of the fog-burned player image.
   * Null on maps from before 1.4, read as empty.
   */
  dmAnnotations: text("dm_annotations", { mode: "json" }).$type<MapAnnotation[] | null>(),
  /** Whether the DM currently shows their DM-only layer (a declutter switch). */
  dmLayerVisible: integer("dm_layer_visible", { mode: "boolean" }).notNull().default(true),
  /** This round's movement trails; DM-only, like the layer above. */
  movementTrails: text("movement_trails", { mode: "json" }).$type<MovementTrails | null>(),
  /** Whether the DM's canvas draws movement trails. */
  showTrails: integer("show_trails", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Locations (World)                                                          */
/* -------------------------------------------------------------------------- */

export const locations = sqliteTable("locations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  type: text("type").notNull().default("location"),
  parentLocationId: integer("parent_location_id").references(
    (): AnySQLiteColumn => locations.id,
    { onDelete: "set null" },
  ),
  mapImageUrl: text("map_image_url"),
  mapPins: text("map_pins", { mode: "json" })
    .notNull()
    .$type<MapPin[]>()
    .$defaultFn(() => []),
  gridData: text("grid_data", { mode: "json" }).$type<GridData | null>(),
  notes: text("notes").notNull().default(""),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Atlas (World maps)                                                         */
/* -------------------------------------------------------------------------- */

// Locations stay records in their own right — shops, roll tables and rumors
// reference them — so a map never replaces a location, it only places one.
export { ATLAS_LINK_TYPES, type AtlasLinkType } from "../lib/atlas/link-types";

/**
 * One stroke of exploration fog, in 0–1 image coordinates (x across the width,
 * y down the height). A brush radius is a fraction of the image *width*, so a
 * stroke stays round on a non-square map. Strokes apply in order on top of a
 * fully hidden map: "reveal" uncovers, "hide" covers again.
 */
export type AtlasFogOp =
  | {
      id: string;
      mode: "reveal" | "hide";
      kind: "brush";
      radius: number;
      points: [number, number][];
    }
  | {
      id: string;
      mode: "reveal" | "hide";
      kind: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
    };

export const atlasMaps = sqliteTable("atlas_maps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  imageUrl: text("image_url"),
  /** The image's natural size in pixels; 0 until the editor has measured it. */
  width: integer("width").notNull().default(0),
  height: integer("height").notNull().default(0),
  parentMapId: integer("parent_map_id").references(
    (): AnySQLiteColumn => atlasMaps.id,
    { onDelete: "set null" },
  ),
  /** The location this map was migrated from (or depicts), if any. */
  sourceLocationId: integer("source_location_id").references(() => locations.id, {
    onDelete: "set null",
  }),
  revealToPlayers: integer("reveal_to_players", { mode: "boolean" })
    .notNull()
    .default(false),
  /** When the DM last revealed it; the newest revealed map is the one on screen. */
  revealedAt: integer("revealed_at", { mode: "timestamp_ms" }),
  fogEnabled: integer("fog_enabled", { mode: "boolean" }).notNull().default(false),
  fog: text("fog", { mode: "json" })
    .notNull()
    .$type<AtlasFogOp[]>()
    .$defaultFn(() => []),
  /**
   * The base image with fogged areas burned out, rendered by the DM's browser
   * whenever the fog changes. It is the only image the player view is ever
   * given while fog is on, so undiscovered terrain never leaves the DM's
   * machine. Cleared (fail closed) whenever the fog or base image changes.
   */
  playerImageUrl: text("player_image_url"),
  ...timestamps,
});

/** Marker categories are per campaign and editable; a starter set is seeded. */
export const atlasCategories = sqliteTable("atlas_categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  color: text("color").notNull().default("#d4a017"),
  icon: text("icon").notNull().default("map-pin"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...timestamps,
});

export const atlasMarkers = sqliteTable("atlas_markers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  mapId: integer("map_id")
    .notNull()
    .references(() => atlasMaps.id, { onDelete: "cascade" }),
  /** Position as a 0–1 fraction of the image, so it holds at every zoom and resolution. */
  x: real("x").notNull(),
  y: real("y").notNull(),
  title: text("title").notNull().default(""),
  /** Markdown popup body. Players see it when the marker is revealed. */
  description: text("description").notNull().default(""),
  /** Markdown for the DM only; never sent to the player view or a player export. */
  dmNotes: text("dm_notes").notNull().default(""),
  categoryId: integer("category_id").references(() => atlasCategories.id, {
    onDelete: "set null",
  }),
  /** Per-marker overrides of the category's icon and colour. */
  icon: text("icon"),
  color: text("color"),
  linkType: text("link_type", { enum: ATLAS_LINK_TYPES }),
  linkId: integer("link_id"),
  /** Clicking the marker opens this child map. */
  portalMapId: integer("portal_map_id").references(
    (): AnySQLiteColumn => atlasMaps.id,
    { onDelete: "set null" },
  ),
  /** Kept off the player view even where the fog is lifted. */
  hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Story Events                                                               */
/* -------------------------------------------------------------------------- */

export const storyEvents = sqliteTable("story_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  sessionNumber: integer("session_number"),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  eventType: text("event_type", {
    enum: ["session_log", "plot_thread", "milestone", "event"],
  })
    .notNull()
    .default("event"),
  status: text("status", { enum: ["open", "resolved"] }).notNull().default("open"),
  inWorldDate: text("in_world_date"),
  realDate: text("real_date"),
  linkedNpcIds: text("linked_npc_ids", { mode: "json" })
    .notNull()
    .$type<number[]>()
    .$defaultFn(() => []),
  linkedLocationIds: text("linked_location_ids", { mode: "json" })
    .notNull()
    .$type<number[]>()
    .$defaultFn(() => []),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Factions                                                                   */
/* -------------------------------------------------------------------------- */

export const factions = sqliteTable("factions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  goals: text("goals").notNull().default(""),
  resources: text("resources").notNull().default(""),
  secrets: text("secrets").notNull().default(""),
  relationshipWithPlayers: text("relationship_with_players", {
    enum: ["allied", "neutral", "hostile", "unknown"],
  })
    .notNull()
    .default("unknown"),
  keyNpcIds: text("key_npc_ids", { mode: "json" })
    .notNull()
    .$type<number[]>()
    .$defaultFn(() => []),
  notes: text("notes").notNull().default(""),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Calendar Events                                                            */
/* -------------------------------------------------------------------------- */

export const calendarEvents = sqliteTable("calendar_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  inWorldDate: text("in_world_date"),
  realDate: text("real_date"),
  eventType: text("event_type", {
    enum: ["festival", "quest_deadline", "random_event", "other"],
  })
    .notNull()
    .default("other"),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Shops                                                                      */
/* -------------------------------------------------------------------------- */

export const shops = sqliteTable("shops", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  locationId: integer("location_id").references(() => locations.id, {
    onDelete: "set null",
  }),
  ownerNpcId: integer("owner_npc_id").references(() => npcs.id, {
    onDelete: "set null",
  }),
  notes: text("notes").notNull().default(""),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Shop Items                                                                 */
/* -------------------------------------------------------------------------- */

export const shopItems = sqliteTable("shop_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  shopId: integer("shop_id")
    .notNull()
    .references(() => shops.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  price: text("price").notNull().default(""),
  quantity: integer("quantity").notNull().default(1),
  itemType: text("item_type").notNull().default(""),
  rarity: text("rarity").notNull().default("common"),
});

/* -------------------------------------------------------------------------- */
/*  Roll Tables                                                                */
/* -------------------------------------------------------------------------- */

export const rollTables = sqliteTable("roll_tables", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  entries: text("entries", { mode: "json" })
    .notNull()
    .$type<RollTableEntry[]>()
    .$defaultFn(() => []),
  /** A random-encounter table for this place, rolled from its page. */
  locationId: integer("location_id").references(() => locations.id, {
    onDelete: "set null",
  }),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Session Prep                                                               */
/* -------------------------------------------------------------------------- */

export const sessionPreps = sqliteTable("session_preps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  sessionNumber: integer("session_number"),
  sessionDate: text("session_date"),
  status: text("status", { enum: ["planned", "completed"] })
    .notNull()
    .default("planned"),
  plannedEncounters: text("planned_encounters", { mode: "json" })
    .notNull()
    .$type<number[]>()
    .$defaultFn(() => []),
  plannedNpcs: text("planned_npcs", { mode: "json" })
    .notNull()
    .$type<number[]>()
    .$defaultFn(() => []),
  plotPoints: text("plot_points", { mode: "json" })
    .notNull()
    .$type<PlotPoint[]>()
    .$defaultFn(() => []),
  dmNotes: text("dm_notes").notNull().default(""),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Notes                                                                      */
/* -------------------------------------------------------------------------- */

export const notes = sqliteTable("notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""),
  content: text("content").notNull().default(""),
  isPinned: integer("is_pinned", { mode: "boolean" }).notNull().default(false),
  color: text("color").notNull().default("default"),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Quests (Feature 3)                                                         */
/* -------------------------------------------------------------------------- */

export const quests = sqliteTable("quests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  status: text("status", { enum: ["active", "on-hold", "completed", "failed"] })
    .notNull()
    .default("active"),
  subObjectives: text("sub_objectives", { mode: "json" })
    .notNull()
    .$type<SubObjective[]>()
    .$defaultFn(() => []),
  linkedNpcIds: text("linked_npc_ids", { mode: "json" })
    .notNull()
    .$type<number[]>()
    .$defaultFn(() => []),
  linkedLocationIds: text("linked_location_ids", { mode: "json" })
    .notNull()
    .$type<number[]>()
    .$defaultFn(() => []),
  reward: text("reward").notNull().default(""),
  sessionNumber: integer("session_number"),
  notes: text("notes").notNull().default(""),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Magic Items (Feature 9)                                                    */
/* -------------------------------------------------------------------------- */

export const magicItems = sqliteTable("magic_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  characterId: integer("character_id").references(() => characters.id, {
    onDelete: "set null",
  }),
  name: text("name").notNull(),
  itemType: text("item_type").notNull().default("wondrous"),
  rarity: text("rarity").notNull().default("common"),
  description: text("description").notNull().default(""),
  requiresAttunement: integer("requires_attunement", { mode: "boolean" })
    .notNull()
    .default(false),
  isAttuned: integer("is_attuned", { mode: "boolean" }).notNull().default(false),
  charges: integer("charges"),
  chargesMax: integer("charges_max"),
  rechargeCondition: text("recharge_condition").notNull().default(""),
  isCursed: integer("is_cursed", { mode: "boolean" }).notNull().default(false),
  source,
  notes: text("notes").notNull().default(""),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Handouts (Feature 7)                                                       */
/* -------------------------------------------------------------------------- */

export const handouts = sqliteTable("handouts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  content: text("content").notNull().default(""),
  imageUrl: text("image_url"),
  isRevealed: integer("is_revealed", { mode: "boolean" }).notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Rumors (Feature 14)                                                        */
/* -------------------------------------------------------------------------- */

export const rumors = sqliteTable("rumors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  source: text("source").notNull().default(""),
  sourceLocationId: integer("source_location_id").references(() => locations.id, {
    onDelete: "set null",
  }),
  sourceNpcId: integer("source_npc_id").references(() => npcs.id, {
    onDelete: "set null",
  }),
  isFollowedUp: integer("is_followed_up", { mode: "boolean" })
    .notNull()
    .default(false),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  Progress clocks                                                            */
/* -------------------------------------------------------------------------- */

/** Blades-style segmented clocks for looming threats and long projects. */
export const clocks = sqliteTable("clocks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  segments: integer("segments").notNull().default(4),
  filled: integer("filled").notNull().default(0),
  color: text("color").notNull().default("#d4a017"),
  note: text("note").notNull().default(""),
  /** Shown on the player view while set. */
  revealToPlayers: integer("reveal_to_players", { mode: "boolean" })
    .notNull()
    .default(false),
  ...timestamps,
});

/* -------------------------------------------------------------------------- */
/*  App settings                                                               */
/* -------------------------------------------------------------------------- */

/**
 * App-wide key/value settings that must survive restarts. Browser storage is
 * no good for these in the desktop app: the bundled server gets a new port on
 * every launch, so the page's origin — and its localStorage — changes too.
 */
/* -------------------------------------------------------------------------- */
/*  Custom generator lists (1.1)                                               */
/* -------------------------------------------------------------------------- */

/**
 * The DM's own entries for one field of one generator ("npc" / "hook"), per
 * campaign. "mix" adds them to the built-in pool; "only" draws from them alone
 * (falling back to the built-ins while the list is empty).
 */
export const generatorLists = sqliteTable(
  "generator_lists",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    campaignId: integer("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    generatorId: text("generator_id").notNull(),
    fieldKey: text("field_key").notNull(),
    entries: text("entries", { mode: "json" })
      .notNull()
      .$type<string[]>()
      .$defaultFn(() => []),
    mode: text("mode", { enum: ["mix", "only"] }).notNull().default("mix"),
    ...timestamps,
  },
  (t) => [uniqueIndex("generator_lists_campaign_field_idx").on(t.campaignId, t.generatorId, t.fieldKey)],
);

/**
 * A named dice roll the DM keeps to hand ("Longsword attack", 1d20+7), per
 * campaign. Rolls exactly like typing the formula into the dice roller with
 * that roll mode selected.
 */
export const savedRolls = sqliteTable("saved_rolls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  formula: text("formula").notNull(),
  mode: text("mode", { enum: ["normal", "advantage", "disadvantage"] })
    .notNull()
    .default("normal"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...timestamps,
});

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date()),
});

/* -------------------------------------------------------------------------- */
/*  Backups                                                                    */
/* -------------------------------------------------------------------------- */

export const backups = sqliteTable("backups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id").references(() => campaigns.id, {
    onDelete: "cascade",
  }),
  filePath: text("file_path").notNull(),
  label: text("label").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/* -------------------------------------------------------------------------- */
/*  Inferred types                                                             */
/* -------------------------------------------------------------------------- */

export type Campaign = typeof campaigns.$inferSelect;
export type NewCampaign = typeof campaigns.$inferInsert;
export type Character = typeof characters.$inferSelect;
export type NewCharacter = typeof characters.$inferInsert;
export type CharacterResource = typeof characterResources.$inferSelect;
export type NewCharacterResource = typeof characterResources.$inferInsert;
export type Spell = typeof spells.$inferSelect;
export type NewSpell = typeof spells.$inferInsert;
export type SpellSlot = typeof spellSlots.$inferSelect;
export type NewSpellSlot = typeof spellSlots.$inferInsert;
export type InventoryItem = typeof inventoryItems.$inferSelect;
export type NewInventoryItem = typeof inventoryItems.$inferInsert;
export type Npc = typeof npcs.$inferSelect;
export type NewNpc = typeof npcs.$inferInsert;
export type NpcRelationship = typeof npcRelationships.$inferSelect;
export type NewNpcRelationship = typeof npcRelationships.$inferInsert;
export type Encounter = typeof encounters.$inferSelect;
export type NewEncounter = typeof encounters.$inferInsert;
export type CombatParticipant = typeof combatParticipants.$inferSelect;
export type NewCombatParticipant = typeof combatParticipants.$inferInsert;
export type CombatLogEntry = typeof combatLogEntries.$inferSelect;
export type NewCombatLogEntry = typeof combatLogEntries.$inferInsert;
export type BattleMap = typeof battleMaps.$inferSelect;
export type NewBattleMap = typeof battleMaps.$inferInsert;
export type Document = typeof documents.$inferSelect;
export type NewDocument = typeof documents.$inferInsert;
export type HomebrewSpell = typeof homebrewSpells.$inferSelect;
export type NewHomebrewSpell = typeof homebrewSpells.$inferInsert;
export type HomebrewFeat = typeof homebrewFeats.$inferSelect;
export type NewHomebrewFeat = typeof homebrewFeats.$inferInsert;
export type MindMap = typeof mindMaps.$inferSelect;
export type NewMindMap = typeof mindMaps.$inferInsert;
export type SoundAsset = typeof soundAssets.$inferSelect;
export type NewSoundAsset = typeof soundAssets.$inferInsert;
export type Soundscape = typeof soundscapes.$inferSelect;
export type NewSoundscape = typeof soundscapes.$inferInsert;
export type Location = typeof locations.$inferSelect;
export type NewLocation = typeof locations.$inferInsert;
export type AtlasMap = typeof atlasMaps.$inferSelect;
export type NewAtlasMap = typeof atlasMaps.$inferInsert;
export type AtlasCategory = typeof atlasCategories.$inferSelect;
export type NewAtlasCategory = typeof atlasCategories.$inferInsert;
export type AtlasMarker = typeof atlasMarkers.$inferSelect;
export type NewAtlasMarker = typeof atlasMarkers.$inferInsert;
export type StoryEvent = typeof storyEvents.$inferSelect;
export type NewStoryEvent = typeof storyEvents.$inferInsert;
export type Faction = typeof factions.$inferSelect;
export type NewFaction = typeof factions.$inferInsert;
export type CalendarEvent = typeof calendarEvents.$inferSelect;
export type NewCalendarEvent = typeof calendarEvents.$inferInsert;
export type Shop = typeof shops.$inferSelect;
export type NewShop = typeof shops.$inferInsert;
export type ShopItem = typeof shopItems.$inferSelect;
export type NewShopItem = typeof shopItems.$inferInsert;
export type RollTable = typeof rollTables.$inferSelect;
export type NewRollTable = typeof rollTables.$inferInsert;
export type SessionPrep = typeof sessionPreps.$inferSelect;
export type NewSessionPrep = typeof sessionPreps.$inferInsert;
export type Note = typeof notes.$inferSelect;
export type NewNote = typeof notes.$inferInsert;
export type Quest = typeof quests.$inferSelect;
export type NewQuest = typeof quests.$inferInsert;
export type MagicItem = typeof magicItems.$inferSelect;
export type NewMagicItem = typeof magicItems.$inferInsert;
export type Handout = typeof handouts.$inferSelect;
export type NewHandout = typeof handouts.$inferInsert;
export type Rumor = typeof rumors.$inferSelect;
export type NewRumor = typeof rumors.$inferInsert;
export type Clock = typeof clocks.$inferSelect;
export type NewClock = typeof clocks.$inferInsert;
export type Backup = typeof backups.$inferSelect;
export type NewBackup = typeof backups.$inferInsert;
export type GeneratorList = typeof generatorLists.$inferSelect;
export type SavedRoll = typeof savedRolls.$inferSelect;
export type NewGeneratorList = typeof generatorLists.$inferInsert;
