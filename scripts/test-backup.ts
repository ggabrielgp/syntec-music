import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFallbackBank } from "../src/types/t8.ts";
import {
  BACKUP_SCHEMA,
  BACKUP_VERSION,
  backupFileName,
  parseBackupJson,
  serializeBackup,
  serializeBackupJson,
} from "../src/storage/backup.ts";

function validBackupText(): string {
  return serializeBackupJson(createFallbackBank(), new Date("2026-12-24T12:00:00.000Z"));
}

describe("syntec t8 backup", () => {
  it("serializes a versioned backup of the factory bank", () => {
    const backup = serializeBackup(createFallbackBank(), new Date("2026-12-24T15:04:05.000Z"));
    assert.equal(backup.schema, BACKUP_SCHEMA);
    assert.equal(backup.version, BACKUP_VERSION);
    assert.equal(backup.exportedAt, "2026-12-24T15:04:05.000Z");
    assert.equal(backup.bank.patterns.length, 64);
    assert.equal(backup.persisted.storageKey, "syntec_t8_bank_v1");
  });

  it("builds a local-date filename", () => {
    assert.equal(backupFileName(new Date(2026, 11, 24)), "syntec-t8-backup-2026-12-24.json");
  });

  it("roundtrips a valid backup", () => {
    const result = parseBackupJson(validBackupText());
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.bank.patterns[0].name, "Acid 303");
      assert.equal(result.bank.active_pattern, 0);
    }
  });

  it("rejects truncated JSON without applying anything", () => {
    const result = parseBackupJson('{"schema":"syntec-t8-backup","version":1');
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /corrupto|incompleto/i);
  });

  it("rejects JSON from another app", () => {
    const result = parseBackupJson(JSON.stringify({ schema: "other-app", version: 1, bank: {} }));
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /Syntec T-8/);
  });

  it("rejects unsupported versions", () => {
    const payload = JSON.parse(validBackupText()) as Record<string, unknown>;
    payload.version = 99;
    const result = parseBackupJson(JSON.stringify(payload));
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /versión/i);
  });

  it("rejects empty pattern banks", () => {
    const payload = JSON.parse(validBackupText()) as { bank: { patterns: unknown[] } };
    payload.bank.patterns = [];
    const result = parseBackupJson(JSON.stringify(payload));
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /vacío|patterns/i);
  });

  it("rejects out-of-range active_pattern", () => {
    const payload = JSON.parse(validBackupText()) as { bank: { active_pattern: number } };
    payload.bank.active_pattern = 64;
    const result = parseBackupJson(JSON.stringify(payload));
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /active_pattern/);
  });

  it("rejects invalid step types", () => {
    const payload = JSON.parse(validBackupText()) as {
      bank: { patterns: Array<{ drum_steps: Array<Array<{ active: unknown }>> }> };
    };
    payload.bank.patterns[0].drum_steps[0][0].active = "yes";
    const result = parseBackupJson(JSON.stringify(payload));
    assert.equal(result.ok, false);
  });

  it("clamps numeric ranges instead of accepting unsafe values", () => {
    const payload = JSON.parse(validBackupText()) as {
      bank: { patterns: Array<{ bpm: number; last_step: number; bass_steps: Array<{ note: number }> }> };
    };
    payload.bank.patterns[0].bpm = 999;
    payload.bank.patterns[0].last_step = 99;
    payload.bank.patterns[0].bass_steps[0].note = 200;
    const result = parseBackupJson(JSON.stringify(payload));
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.bank.patterns[0].bpm, 300);
      assert.equal(result.bank.patterns[0].last_step, 32);
      assert.equal(result.bank.patterns[0].bass_steps[0].note, 96);
    }
  });
});
