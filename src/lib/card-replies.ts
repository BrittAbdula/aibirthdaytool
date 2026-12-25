import { isApology } from './card-intent'

const replies = {
  heard: 'I hear you',
  time: 'I need some time',
  talk: 'I’m ready to talk',
  smile: 'This made me smile',
  thanks: 'Thank you for thinking of me',
  remembered: 'You remembered!',
  yes: 'They said yes',
}

export function replyChoices(type: string) {
  const codes: (keyof typeof replies)[] = isApology(type) ? ['heard', 'time', 'talk'] :
    type === 'birthday' ? ['remembered', 'smile', 'thanks'] : ['smile', 'thanks']
  return codes.map(code => ({ code, label: replies[code] }))
}

export function replyLabel(value: unknown) {
  const answer = (value as { answer?: unknown } | null)?.answer
  return typeof answer === 'string' && Object.hasOwn(replies, answer) ? replies[answer as keyof typeof replies] : undefined
}
