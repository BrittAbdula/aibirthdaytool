import assert from 'node:assert/strict'
import { LIVE_PALETTES, buildLiveCard, contrastRatio, displayName, nameWidth, ordinal, sceneFor } from '../src/lib/live-card'

// Every occasion the picker offers draws something, including custom generators.
for (const type of ['birthday', 'anniversary', 'valentine', 'sorry', 'sorry-link', 'thank-you', 'thankyou', 'congratulations', 'love',
  'get-well', 'graduation', 'wedding', 'holiday', 'baby', 'my-custom-card', '']) {
  const card = buildLiveCard({ cardType: type })
  assert.ok(card.headline && card.name && card.message, `${type} has copy before anything is typed`)
  assert.equal(card.hasName, false)
}
assert.equal(sceneFor('sorry-card-for-gf'), 'drafts')

// The name is the artwork: one candle per letter.
const maya = buildLiveCard({ cardType: 'birthday', recipientName: ' Maya ', age: 28 })
assert.deepEqual([maya.units.length, maya.count, maya.headline], [4, 4, 'Happy 28th birthday'])
assert.equal(buildLiveCard({ cardType: 'birthday', age: 'abc' }).headline, 'Happy birthday')

// Joined scripts stay whole, and decorations still follow the length.
const priya = buildLiveCard({ cardType: 'birthday', recipientName: 'प्रिया' })
assert.equal(priya.units.length, 1)
assert.ok(priya.count >= 2)
assert.equal(buildLiveCard({ cardType: 'birthday', recipientName: '小明' }).units.length, 2)

// People paste sentences into the name field.
assert.equal(displayName('John & Mary Smith'), 'John & Mary')
assert.equal(displayName('My dearest best friend in the whole world'), 'My dearest')
assert.equal(displayName('Supercalifragilistic').length, 13)

assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 101, 111].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '101st', '111th'])
assert.equal(buildLiveCard({ cardType: 'anniversary', yearsTogether: '12' }).rings, 12)
assert.equal(buildLiveCard({ cardType: 'anniversary', yearsTogether: '1' }).headline, '1 year together')

// The sender's own words always replace the example, and a memory stands in for a missing message.
assert.equal(buildLiveCard({ cardType: 'love', message: 'Hi', sharedMemory: 'Fries' }).message, 'Hi')
assert.equal(buildLiveCard({ cardType: 'love', sharedMemory: 'Fries' }).message, 'Fries')
assert.ok(nameWidth(['W', 'M']) > nameWidth(['I', 'J']))

for (const [scene, moods] of Object.entries(LIVE_PALETTES)) {
  for (const [mood, palette] of Object.entries(moods)) {
    assert.ok(contrastRatio(palette.ink, palette.bg) >= 4.5, `${scene}/${mood} headline ${contrastRatio(palette.ink, palette.bg).toFixed(2)}`)
    assert.ok(contrastRatio(palette.text, palette.base) >= 4.5, `${scene}/${mood} message ${contrastRatio(palette.text, palette.base).toFixed(2)}`)
  }
}
console.log('live card tests passed')
