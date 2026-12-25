/* Two sheets of paper that say who each subscription is for. */

const CIRCLED: Record<number, string> = { 3: 'Mum', 9: 'Leo', 14: 'Raj', 22: 'Priya', 27: 'Grandad' }

/** A month on the wall with somebody's day in every week. */
export function CalendarArt() {
  return (
    <svg viewBox="0 0 240 268" className="pl-art" aria-hidden>
      <rect width="240" height="268" rx="5" fill="#FFFDF7" />
      <path d="M0 5a5 5 0 0 1 5-5h230a5 5 0 0 1 5 5v41H0Z" fill="#A82C54" />
      <text x="16" y="31" className="pl-serif" fontSize="22" fill="#FFF1E8">March</text>
      {Array.from({ length: 31 }, (_, index) => {
        const day = index + 1
        const x = 24 + (index % 7) * 32
        const y = 72 + Math.floor(index / 7) * 42
        const name = CIRCLED[day]
        return (
          <g key={day}>
            <text x={x} y={y} textAnchor="middle" className="pl-sans" fontSize="12" fill={name ? '#7A1C3C' : '#6B7283'} fontWeight={name ? 700 : 500}>{day}</text>
            {name && (
              <>
                <path d={`M${x + 8} ${y - 13}c-9-5-20-1-20 8s8 13 16 11 13-9 9-15-9-7-15-5`} fill="none" stroke="#B4375F" strokeWidth="1.7" strokeLinecap="round" />
                <text x={Math.min(x, 206)} y={y + 21} textAnchor="middle" className="pl-hand" fontSize="17" fill="#B4375F">{name}</text>
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}

const ROSTER = [
  ['Ana', 'birthday', '3 Mar'], ['Dev', 'five years', '8 Mar'], ['Jo', 'new baby', '11 Mar'],
  ['Mark', 'birthday', '19 Mar'], ['Sofia', 'last day', '24 Mar'], ['Tom', 'birthday', '30 Mar'],
]

/** The list on the desk of whoever looks after the team. */
export function RosterArt() {
  return (
    <svg viewBox="0 0 240 268" className="pl-art" aria-hidden>
      <rect width="240" height="268" rx="5" fill="#FFFDF7" />
      <path d="M34 0v268" stroke="#E9A7AE" strokeWidth="1.2" />
      <text x="46" y="33" className="pl-serif" fontSize="20" fill="#202A3D">The team</text>
      {ROSTER.map(([name, what, when], index) => {
        const y = 71 + index * 35
        return (
          <g key={name}>
            <path d={`M0 ${y + 10}h240`} stroke="#CFDCE8" strokeWidth="1" />
            <text x="46" y={y} className="pl-hand" fontSize="21" fill="#2B3A63">{name}</text>
            <text x="104" y={y} className="pl-hand" fontSize="17" fill="#525B70">{what}</text>
            <text x="228" y={y} textAnchor="end" className="pl-sans" fontSize="11" fill="#525B70">{when}</text>
            {index < 4 && <path d={`M11 ${y - 6}l5 6 10-14`} fill="none" stroke="#28503F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
          </g>
        )
      })}
    </svg>
  )
}
