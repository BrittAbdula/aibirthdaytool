import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readStudioDraft, saveStudioDraft } from '../src/lib/studio-draft'
import { cardDate, cardSource, groupPeople, mailSummary, occasionWord, parsePeople, personKey, sharePath } from '../src/lib/my-cards'

const at = (day: string) => new Date(`${day}T23:30:00Z`)

// Names travel to the delete action whole. "Smith, John" used to be split and could match a different "Smith".
const names: [string, string][] = [['friend', 'Mia'], ['friend', 'Smith, John'], ['other', 'A::B'], ['sister', '王小明'], ['friend', ' Ana ']]
assert.deepEqual(parsePeople(names.map(([relationship, name]) => personKey(relationship, name))),
  names.map(([relationship, recipientName]) => ({ relationship, recipientName })))
assert.deepEqual(parsePeople(['', 'friend', 'friend::', '::Mia', null, 3]), [])
const action = readFileSync('src/app/my-cards/actions.ts', 'utf8')
assert.match(action, /parsePeople\(formData\.getAll\('groups'\)\)/)
assert.equal((action.match(/userId: session\.user\.id/g) || []).length >= 5, true, 'every query is limited to the signed-in person')

// One envelope per person, signed the way the latest card was.
const people = groupPeople([
  { relationship: 'friend', recipientName: 'Mia', senderName: 'Sam', createdAt: at('2026-01-02') },
  { relationship: 'friend', recipientName: 'Mia', senderName: 'S.', createdAt: at('2026-03-02') },
  { relationship: 'sister', recipientName: 'Mia', senderName: null, createdAt: at('2026-02-02') },
  { relationship: 'friend', recipientName: null, senderName: null, createdAt: at('2026-04-02') },
])
assert.deepEqual(people.map(person => [person.relationship, person.cardCount, person.senderName]), [['friend', 2, 'S.'], ['sister', 1, null]])

// Pictures: the uploaded one, or markup kept in the row. Card data that is not markup is not a picture.
assert.equal(cardSource({ r2Url: 'https://x/y.svg', responseContent: '<svg/>' }), 'https://x/y.svg')
assert.equal(cardSource({ r2Url: null, responseContent: ' <svg/>' }), 'data:image/svg+xml;charset=utf-8,%20%3Csvg%2F%3E')
assert.equal(cardSource({ r2Url: null, responseContent: '{"version":1}' }), '')
assert.equal(cardSource({ r2Url: null, responseContent: null }), '')
assert.equal(sharePath({ id: 'abc', customUrl: null }), '/to/abc/')
assert.equal(sharePath({ id: 'abc', customUrl: 'for mia' }), '/to/for%20mia/')

assert.equal(cardDate(at('2026-12-03'), at('2026-12-24')), 'Dec 3')
assert.equal(cardDate(at('2025-12-03'), at('2026-12-24')), 'Dec 3, 2025')
assert.equal(occasionWord('birthday'), 'birthday')
assert.equal(occasionWord('christmas'), 'Christmas')

// Opens were not recorded for older links, so the page never says that a link has not been opened.
assert.equal(mailSummary(0, []), 'Everything you make is kept here, along with the replies that come back.')
assert.equal(mailSummary(1, [{ opened: true }]), 'You’ve made cards for 1 person. 1 link has been opened.')
assert.equal(mailSummary(3, [{ opened: true }, { reply: 'Thanks' }, {}]), 'You’ve made cards for 3 people. 2 links have been opened, and 1 reply came back.')
const client = readFileSync('src/app/my-cards/my-cards-client.tsx', 'utf8')
assert.doesNotMatch(client, /not opened|unopened/i)

// "Make another" hands the person over under the generator's own field names, spelled like its choices.
const store = new Map<string, string>()
Object.assign(globalThis, { sessionStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) } })
saveStudioDraft('Mia', { relationship: 'best_friend', signed: 'Sam' })
assert.deepEqual(readStudioDraft(), { recipientName: 'Mia', to: 'Best Friend', relationship: 'Best Friend', signed: 'Sam', senderName: 'Sam' })
saveStudioDraft('Mia')
assert.deepEqual(readStudioDraft(), { recipientName: 'Mia' })

console.log('my-cards tests passed')
