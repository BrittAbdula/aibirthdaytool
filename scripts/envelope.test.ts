import assert from 'node:assert/strict'
import { STATIONERY, handWidth, isQuiet, letterParts, postmark, stationeryFor } from '../src/lib/envelope'
import { LIVE_PALETTES } from '../src/lib/live-card'

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

// Every occasion has its own envelope, and everything written on it can be read.
assert.deepEqual(Object.keys(STATIONERY).sort(), Object.keys(LIVE_PALETTES).sort())
for (const [scene, kit] of Object.entries(STATIONERY)) {
  const pairs: [string, string, string][] = [
    ['name on paper', kit.ink, kit.paper], ['initial on wax', kit.waxInk, kit.wax], ['text on desk', '#202A3D', kit.desk],
    ['muted text on desk', '#525B70', kit.desk], ['button label', '#FFFFFF', kit.accent], ['signature on the letter', kit.accent, '#FFFDF7'],
  ]
  for (const [what, front, back] of pairs) {
    assert.ok(contrast(front, back) >= 4.5, `${scene}: ${what} is ${contrast(front, back).toFixed(2)}:1`)
  }
}

// Apologies and hard days never count down and never throw confetti.
for (const type of ['sorry', 'sympathy', 'thinking']) {
  assert.ok(isQuiet(type), type)
  assert.deepEqual(stationeryFor(type).confetti, [], type)
}
assert.ok(!isQuiet('birthday') && stationeryFor('birthday').confetti.length > 0)
assert.ok(stationeryFor('an occasion nobody has heard of').paper)

// The letter keeps the sender's own greeting and sign-off instead of adding a second one.
assert.deepEqual(letterParts(' Come hungry. ', 'June', 'Sam'), { greeting: 'June,', body: 'Come hungry.', signature: 'Sam' })
assert.equal(letterParts('Dear June,\nCome hungry.', 'June', 'Sam').greeting, '')
assert.equal(letterParts('Happy birthday, June!', 'June', null).greeting, '')
assert.equal(letterParts('Come hungry.\n\nLove, Sam', 'June', 'Sam').signature, '')
assert.deepEqual(letterParts('Come hungry.', null, null), { greeting: '', body: 'Come hungry.', signature: '' })

assert.equal(postmark(new Date('2026-12-24T23:30:00Z')), '24 DEC 2026')
assert.equal(postmark(null), '')
assert.ok(handWidth('小明') > handWidth('Al'))

console.log('envelope tests passed')
