/** Today's date in the *local* timezone as YYYY-MM-DD. (toISOString() is
 *  UTC, which in the evening in Africa/Europe/Asia already reads tomorrow.) */
export function localToday(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function formatPlanDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const today = localToday()
  const label = date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  if (iso === today) return `Today · ${label}`
  return label
}

export function planLabel(p: { date: string; label: string | null }): string {
  return p.label ? `${formatPlanDate(p.date)} — ${p.label}` : formatPlanDate(p.date)
}
