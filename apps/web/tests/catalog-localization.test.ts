import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cardCategoryLabel, cardDescription, cardPool, cardRarityLabel, rarities } from '../components/cards/catalog'
import { categories, commands } from '../components/commands/catalog'

const thai = /\p{Script=Thai}/u

test('every command has complete Thai and English catalog copy', () => {
  for (const category of categories) {
    assert.match(category.label, thai, category.id)
    assert.ok(category.en.trim(), category.id)
    assert.doesNotMatch(category.en, thai, category.id)
  }

  for (const command of commands) {
    for (const text of [command.description, command.condition, command.cooldown]) {
      if (!text) continue
      assert.match(text.th, thai, command.name)
      assert.ok(text.en.trim(), command.name)
      assert.doesNotMatch(text.en, thai, command.name)
    }
    if (typeof command.example === 'string') {
      assert.doesNotMatch(command.example, thai, command.name)
    } else {
      assert.ok(command.example.th.trim(), command.name)
      assert.ok(command.example.en.trim(), command.name)
      assert.doesNotMatch(command.example.en, thai, command.name)
    }
  }
})

test('every card has localized lore and a category label without changing its name', () => {
  for (const card of cardPool) {
    assert.match(cardDescription(card, 'th'), thai, card.id)
    assert.match(cardCategoryLabel(card.category, 'th'), thai, card.id)
    for (const text of [card.name, cardDescription(card, 'en'), cardCategoryLabel(card.category, 'en')]) {
      assert.ok(text.trim(), card.id)
      assert.doesNotMatch(text, thai, card.id)
    }
  }
  for (const rarity of rarities) {
    assert.ok(cardRarityLabel(rarity, 'th').trim(), rarity)
    assert.ok(cardRarityLabel(rarity, 'en').trim(), rarity)
    assert.doesNotMatch(cardRarityLabel(rarity, 'en'), thai, rarity)
  }
})
