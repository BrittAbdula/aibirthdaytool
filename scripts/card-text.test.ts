import assert from 'node:assert/strict'
import { fileName } from '../src/lib/card-file'
import { hasWords, mentions, replaceName, retype, visibleRuns } from '../src/lib/card-text'

// White space collapses the way SVG draws it, across pieces of one line.
assert.deepEqual(visibleRuns(['\n    ', 'Happy holidays,', '\n   ', ' Sanaya ', '\n  ']), ['', 'Happy holidays,', ' ', 'Sanaya', ''])
assert.deepEqual(visibleRuns(['For ', 'slapping', ' you']), ['For ', 'slapping', ' you'])

// A name keeps its own piece, and so its own lettering, when only the name changes.
assert.deepEqual(retype(['Happy Birthday, ', 'Mia', '!'], 'Happy Birthday, Tom!'), ['Happy Birthday, ', 'Tom', '!'])
assert.deepEqual(retype(['For ', 'slapping', ' you'], 'For slapping you'), ['For ', 'slapping', ' you'])
assert.deepEqual(retype(['I’m ', 'sorry'], 'I’m very sorry'), ['I’m very ', 'sorry'])
assert.deepEqual(retype(['one'], ''), [''])
assert.deepEqual(retype(['', 'Hello', ''], 'Hi'), ['', 'Hi', ''])
assert.deepEqual(retype(['Hey ', 'Mia'], 'Dear Tom'), ['Dear Tom', ''])
assert.deepEqual(retype(['A 😀', ' b'], 'A 😃 b'), ['A 😃', ' b'])
for (const next of ['', 'x', 'Happy', 'Mia!', 'Happy Birthday, Mia!!', 'completely different']) {
  assert.equal(retype(['Happy Birthday, ', 'Mia', '', '!'], next).join(''), next)
}

assert.equal(hasWords('❤️ ✦'), false)
assert.equal(hasWords('30'), true)
assert.equal(hasWords('সোনাই'), true)

// Names are whole words, so Ann does not reach into Anniversary.
assert.equal(replaceName('Happy Anniversary, Ann!', 'Ann', 'Tom'), 'Happy Anniversary, Tom!')
assert.equal(replaceName('MIA, dear Mia', 'mia', 'Tom'), 'TOM, dear Tom')
assert.equal(replaceName('亲爱的小明生日快乐', '小明', 'Tom'), '亲爱的Tom生日快乐')
assert.equal(replaceName('Grandma  Rosalind', 'Grandma Rosalind', 'Nan'), 'Nan')
assert.equal(replaceName('Costs $5 (really)', '$5 (really)', 'x'), 'Costs x')
assert.equal(replaceName('Hello', '  ', 'x'), 'Hello')
assert.equal(replaceName('Happy Birthday, Friend! To my best friend', 'Friend', 'Tom'), 'Happy Birthday, Tom! To my best friend')
assert.equal(replaceName('happy birthday mia', 'mia', 'Tom'), 'happy birthday Tom')
assert.equal(mentions('You are my best friend', 'Friend'), false)
assert.equal(mentions('Happy birthday MIA', 'Mia'), true)
assert.equal(mentions('亲爱的小明', '小明'), true)
assert.equal(mentions('Miami', 'Mia'), false)

assert.equal(fileName('birthday', 'Mia', 'png'), 'birthday-card-for-Mia.png')
assert.equal(fileName('thank-you', ' A/B: C ', 'png'), 'thank-you-card-for-A-B-C.png')
assert.equal(fileName('birthday', '', 'mp4'), 'birthday-card.mp4')

console.log('card text tests passed')
