import assert from "node:assert/strict";
import test from "node:test";
import {
  applyDraw,
  cardPool,
  drawCard,
  emptyCollection,
  packOdds,
  rarityDetails,
} from "../components/cards/catalog";

test("pack odds normalize the same weights used by the draw", () => {
  for (const pack of ["holo", "prism"] as const) {
    const odds = packOdds(pack);
    const totalOdds = odds.reduce((total, { chance }) => total + chance, 0);
    assert.ok(Math.abs(totalOdds - 100) < 0.0001);
    assert.equal(drawCard(pack, 0).id, cardPool[0]?.id);
    assert.equal(drawCard(pack, 0.999999).id, cardPool.at(-1)?.id);
  }
  assert.ok(packOdds("prism").at(-1)!.chance > packOdds("holo").at(-1)!.chance);
});

test("a second copy becomes dust and leaves the owned catalog unchanged", () => {
  const card = drawCard("holo", 0);
  const first = applyDraw(emptyCollection, card);
  assert.deepEqual(first.owned, [card.id]);
  assert.equal(first.dust, 0);
  const duplicate = applyDraw(first, card);
  assert.deepEqual(duplicate.owned, [card.id]);
  assert.equal(duplicate.dust, rarityDetails[card.rarity].dust);
  assert.equal(duplicate.opened, 2);
});
