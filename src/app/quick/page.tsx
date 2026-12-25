import { quickType } from '@/lib/quick-card'
import QuickCard from './QuickCard'

export const metadata = { title: 'Make a free interactive card | MewTruCard' }

export default async function QuickPage({ searchParams }: {
  searchParams: Promise<{ mode?: string; occasion?: string }>
}) {
  const { mode, occasion } = await searchParams
  const entry = mode === 'reply' || mode === 'remix' ? mode : 'quick'
  const type = quickType(typeof occasion === 'string' ? occasion : 'birthday')
  return <QuickCard key={entry + type} initialType={type} entry={entry} />
}
