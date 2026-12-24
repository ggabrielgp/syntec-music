import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFallbackBank } from "../src/types/t8.ts";
import {
  cloneHowItWorksPattern,
  createHowItWorksSnapshot,
  getHowItWorksItem,
  HOW_IT_WORKS_CATALOG,
  type HowItWorksId,
} from "../src/howItWorks/catalog.ts";

const EXPECTED_IDS: readonly HowItWorksId[] = [
  "volume",
  "tempo",
  "shift",
  "pattern",
  "play",
  "rec",
  "bd_level",
  "bd_tune",
  "bd_decay",
  "bd_track",
  "sd_level",
  "sd_tune",
  "sd_decay",
  "sd_track",
  "hctom_level",
  "hctom_tune",
  "hc_track",
  "tom_track",
  "hat_level",
  "hat_decay",
  "ch_track",
  "oh_track",
  "bass_level",
  "bass_cutoff",
  "bass_pitch",
  "bass_reso",
  "bass_decay",
  "bass_env_mod",
  "bass_track",
  "kybd",
  "delay",
  "reverb",
  "accent",
  "step_keys",
  "shift_exit_enter",
  "shift_shuffle",
  "shift_last",
  "shift_step_pages",
  "shift_fill",
  "shift_random",
  "shift_clear",
  "shift_fx_toggle",
  "shift_menu",
  "shift_write",
];

const VOSEO_RE =
  /\b(vos|tocás|escuchás|usás|ponés|podés|querés|hacé|probá|subí|bajá|girás|girá|activá|mantené|pulsá|cambiá|elegí)\b/i;

describe("how-it-works catalog (S3, S4, S6)", () => {
  it("covers every expected front-panel control ID without duplicates", () => {
    const catalogIds = HOW_IT_WORKS_CATALOG.map((item) => item.id);
    assert.equal(new Set(catalogIds).size, catalogIds.length, "catalog IDs must be unique");
    assert.equal(catalogIds.length, EXPECTED_IDS.length, "catalog count must match expected front-panel controls");

    for (const id of EXPECTED_IDS) {
      const item = getHowItWorksItem(id);
      assert.ok(item, `missing catalog item for ${id}`);
      assert.equal(item.id, id);
    }
  });

  it("provides non-empty neutral Spanish copy for every control", () => {
    for (const item of HOW_IT_WORKS_CATALOG) {
      const fields = [
        item.label,
        item.category,
        item.summary,
        item.howToUse,
        item.demoTitle,
        item.beforeLabel,
        item.afterLabel,
        item.beforeHint,
        item.afterHint,
      ];
      for (const value of fields) {
        assert.equal(typeof value, "string", `${item.id} metadata must be string`);
        assert.ok(value.trim().length > 0, `${item.id} has an empty metadata field`);
        assert.doesNotMatch(value, VOSEO_RE, `${item.id} must use neutral Spanish (no voseo): "${value}"`);
      }
    }
  });

  it("builds valid normalized 6x32 drum and 32-step bass Before/After demos that genuinely differ", () => {
    for (const item of HOW_IT_WORKS_CATALOG) {
      const demo = item.buildDemo();
      assert.ok(
        Number.isFinite(demo.bpm) && demo.bpm >= 40 && demo.bpm <= 300,
        `${item.id} demo bpm out of range: ${demo.bpm}`
      );

      for (const [label, pat] of [
        ["before", demo.before],
        ["after", demo.after],
      ] as const) {
        assert.equal(pat.drum_steps.length, 6, `${item.id}.${label} must have 6 drum tracks`);
        for (let r = 0; r < 6; r++) {
          assert.equal(pat.drum_steps[r].length, 32, `${item.id}.${label} drum track ${r} must have 32 steps`);
        }
        assert.equal(pat.bass_steps.length, 32, `${item.id}.${label} must have 32 bass steps`);
        assert.equal(pat.motion_steps.length, 32, `${item.id}.${label} must have 32 motion steps`);
        assert.ok(pat.last_step >= 1 && pat.last_step <= 32, `${item.id}.${label} invalid last_step`);
        assert.ok(pat.bass_last_step >= 1 && pat.bass_last_step <= 32, `${item.id}.${label} invalid bass_last_step`);
      }

      assert.notEqual(
        JSON.stringify(demo.before),
        JSON.stringify(demo.after),
        `${item.id} before and after patterns must genuinely differ`
      );
    }
  });

  it("produces unmistakable targeted contrasts on key controls", () => {
    const pages = getHowItWorksItem("shift_step_pages")!.buildDemo();
    assert.equal(pages.before.last_step, 16);
    assert.equal(pages.after.last_step, 32);
    assert.equal(pages.beforeDeck?.page, 0);
    assert.equal(pages.afterDeck?.page, 1);

    const cutoff = getHowItWorksItem("bass_cutoff")!.buildDemo();
    assert.ok(cutoff.after.bass.cutoff > cutoff.before.bass.cutoff + 0.25);

    const delay = getHowItWorksItem("delay")!.buildDemo();
    assert.ok(delay.after.fx.delay_level > delay.before.fx.delay_level + 0.25);

    const reverb = getHowItWorksItem("reverb")!.buildDemo();
    assert.ok(reverb.after.fx.reverb_level > reverb.before.fx.reverb_level + 0.25);

    const shuffle = getHowItWorksItem("shift_shuffle")!.buildDemo();
    assert.equal(shuffle.before.shuffle, 0);
    assert.ok(shuffle.after.shuffle > 0.15);

    const rec = getHowItWorksItem("rec")!.buildDemo();
    assert.equal(rec.after.motion_enabled, true);
    assert.ok(rec.after.motion_steps.some((m) => typeof m.cutoff === "number"));
  });

  it("deep-clones patterns and snapshots without mutating original state", () => {
    const bank = createFallbackBank();
    const original = bank.patterns[0];
    const cloned = cloneHowItWorksPattern(original);

    cloned.bpm = 180;
    cloned.drum_steps[0][0].active = !original.drum_steps[0][0].active;
    cloned.bass_steps[0].note = 72;
    cloned.kit.voices[0].tune = 0.99;
    cloned.bass.cutoff = 0.99;
    cloned.fx.delay_level = 0.99;
    cloned.motion_steps[0].cutoff = 0.77;

    assert.notEqual(original.bpm, 180);
    assert.notEqual(original.drum_steps[0][0].active, cloned.drum_steps[0][0].active);
    assert.notEqual(original.bass_steps[0].note, 72);
    assert.notEqual(original.kit.voices[0].tune, 0.99);
    assert.notEqual(original.bass.cutoff, 0.99);
    assert.notEqual(original.fx.delay_level, 0.99);
    assert.notEqual(original.motion_steps[0].cutoff, 0.77);

    const snap = createHowItWorksSnapshot({
      patternIndex: 0,
      pattern: original,
      bpm: original.bpm,
      playing: true,
      selectedTrack: "BASS",
      col4Track: "TOM",
      col5Track: "OH",
      page: 1,
      deckMode: "KYBD",
      accentMode: true,
      shiftHeld: true,
      recMode: true,
    });

    original.drum_steps[1][4].active = false;
    original.bass.resonance = 0.05;

    assert.equal(snap.pattern.drum_steps[1][4].active, true);
    assert.notEqual(snap.pattern.bass.resonance, 0.05);
    assert.equal(snap.selectedTrack, "BASS");
    assert.equal(snap.col4Track, "TOM");
    assert.equal(snap.col5Track, "OH");
    assert.equal(snap.page, 1);
    assert.equal(snap.deckMode, "KYBD");
    assert.equal(snap.accentMode, true);
    assert.equal(snap.shiftHeld, true);
    assert.equal(snap.recMode, true);
    assert.equal(snap.playing, true);
  });
});
