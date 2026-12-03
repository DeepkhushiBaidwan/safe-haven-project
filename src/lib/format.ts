export const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function dayLabel(date: Date, now = new Date()): string {
  const diff = Math.round((startOfDay(date) - startOfDay(now)) / 86_400_000)
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  return dayFormat.format(date)
}

export function relativeLabel(date: Date, durationMin: number, now = new Date()): string {
  const mins = Math.round((date.getTime() - now.getTime()) / 60_000)
  if (mins <= 0 && mins > -durationMin) return 'happening now'
  if (mins <= 0) return 'started earlier'
  if (mins < 60) return `in ${mins} min`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `in ${hours} hr`
  const days = Math.round(hours / 24)
  return `in ${days} day${days === 1 ? '' : 's'}`
}

export function greeting(now = new Date()): string {
  const h = now.getHours()
  if (h < 12) return 'good morning'
  if (h < 18) return 'good afternoon'
  return 'good evening'
}

export function autoDeleteLabel(hours: number): string {
  if (hours === 0) return 'right after the call'
  if (hours < 24) return `after ${hours} hours`
  const days = hours / 24
  return days === 1 ? 'after 24 hours' : `after ${days} days`
}
