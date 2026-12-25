export const feelings = {
  fun: ['Make them laugh', 'A familiar joke, then a warm last line'],
  loved: ['Feel loved', 'Show affection through one small detail'],
  miss: ['Feel close again', 'Bring back a shared ordinary moment'],
  surprise: ['Surprise them', 'Set up a playful expectation and turn it around'],
  heard: ['Feel understood', 'Name the impact, take responsibility and give them room to reply'],
  repair: ['Make amends', 'Offer a concrete change only if the sender supplied one. Never demand forgiveness'],
  comfort: ['Feel supported', 'Quiet reassurance without pressure to respond'],
} as const

export function isApology(type: string) {
  return /sorry|apolog|forgive/i.test(type)
}

export function occasionGroup(type: string) {
  if (isApology(type)) return 'sorry'
  if (/^thank-?you$/.test(type)) return 'thankyou'
  if (type === 'thinking') return 'thinking'
  if (/love|valentine|miss-you/.test(type)) return 'love'
  if (type === 'anniversary' || type === 'birthday') return type
  return 'other'
}

export function feelingOptions(type: string): (keyof typeof feelings)[] {
  if (isApology(type)) return ['heard', 'repair', 'comfort']
  if (/sympathy|condolence|comfort|get-well/.test(type)) return ['comfort', 'loved', 'miss']
  return ['loved', 'fun', 'miss', 'surprise']
}

export function personalQuestion(type: string, relationship: string, goal: string) {
  if (isApology(type)) return goal === 'repair' ? 'What will you do differently next time?' : 'What do you wish you had understood sooner?'
  if (goal === 'comfort') return 'What would make their day a little easier?'
  if (goal === 'surprise') return 'What unexpected thing do you remember about them?'
  if (goal === 'fun') return 'What would only the two of you find funny?'
  if (goal === 'miss' || type === 'anniversary') return 'Which ordinary moment together would you love to relive?'
  if (/mom|mother|father|dad|parent/i.test(relationship)) return 'What did they do for you that you still remember?'
  if (/friend|bestie/i.test(relationship) && !/girlfriend|boyfriend/i.test(relationship)) return 'What’s one thing you always end up doing together?'
  if (/wife|husband|partner|girlfriend|boyfriend/i.test(relationship) || occasionGroup(type) === 'love') return 'What little habit of theirs do you secretly love?'
  return 'What small detail would make them say “you remembered”?'
}

export function writingDirection(type: string, goal: unknown) {
  const choice = feelingOptions(type).find(key => key === goal)
  return choice ? feelings[choice][1] : isApology(type) ? feelings.heard[1] : ''
}

export function starters(type: string) {
  switch (occasionGroup(type)) {
    case 'sorry': return ['I’m sorry. I should have listened.', 'I understand if you need time.', 'When you’re ready, I’d like to hear how it felt.']
    case 'birthday': return ['My favorite thing about your birthday? You.', 'I hope this year surprises you in all the right ways.', 'The candles are getting a little crowded.']
    case 'thankyou': return ['I noticed what you did for me.', 'It meant more than I managed to say.', 'Thank you for making time for me.']
    case 'love': return ['I want the ordinary Tuesdays with you.', 'Wish I could reach through this screen.', 'You’re still my favorite notification.']
    case 'anniversary': return ['I’d choose us again.', 'I love the little life we share.', 'Here’s to more ordinary days together.']
    default: return ['You’ve been on my mind.', 'I’m so glad I know you.', 'Sending a little warmth your way.']
  }
}
