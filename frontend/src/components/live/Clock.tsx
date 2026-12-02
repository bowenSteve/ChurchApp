import { useEffect, useState } from 'react'

export default function Clock({ className, seconds = false }: { className?: string; seconds?: boolean }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <span className={`tabular-nums ${className ?? ''}`}>
      {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined })}
    </span>
  )
}
