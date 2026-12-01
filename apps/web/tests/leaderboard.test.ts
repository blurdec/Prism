import assert from "node:assert/strict";
import test from "node:test";
import { approvedGuildIds, resolveServer } from "../lib/leaderboard/selection";
import { previewLeaderboard } from "../lib/leaderboard/preview";

test("publication requires an explicitly configured valid guild snowflake", () => {
  assert.deepEqual(approvedGuildIds(undefined), []);
  assert.deepEqual(approvedGuildIds(" , invalid, 0, 99999999999999999999, 123 ; 456"), []);
  assert.deepEqual(
    approvedGuildIds("1045000000000000001, 1045000000000000002 ,1045000000000000001"),
    ["1045000000000000001", "1045000000000000002"],
  );
});

test("a request can only choose an alias in the visible server list", () => {
  const guilds = [{ key: "server-2", name: "Public guild" }, { key: "server-3", name: "Other public guild" }];
  assert.equal(resolveServer(guilds, undefined), guilds[0]);
  assert.equal(resolveServer(guilds, "server-3"), guilds[1]);
  assert.equal(resolveServer(guilds, "server-1"), undefined);
  assert.equal(resolveServer(guilds, "1045000000000000001"), undefined);
  assert.equal(resolveServer(guilds, ["server-2", "server-3"]), undefined);
});

test("each mock server has its own descending voice activity standings", () => {
  const aurora = previewLeaderboard("preview-aurora");
  const midnight = previewLeaderboard("preview-midnight");
  assert.equal(aurora.state, "preview");
  assert.equal(midnight.state, "preview");
  if (aurora.state !== "preview" || midnight.state !== "preview") return;
  assert.equal(aurora.standings.voice[0]?.name, "Nova Relay");
  assert.equal(midnight.standings.voice[0]?.name, "Pixel Moon");
  for (const { standings } of [aurora, midnight]) {
    const minutes = standings.voice.map((row) => BigInt(row.minutes));
    assert.deepEqual(minutes, minutes.toSorted((a, b) => a > b ? -1 : a < b ? 1 : 0));
  }
});
