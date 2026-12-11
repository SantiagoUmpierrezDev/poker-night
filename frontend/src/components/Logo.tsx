// Brand mark: red chip (6 white rim notches, inner ring) with a spade. Fixed colours so it always reads as the brand chip.
export function Logo({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" {...(title ? { role: 'img' } : { 'aria-hidden': true })}>
      {title && <title>{title}</title>}
      <circle cx="28" cy="28" r="28" fill="#D7263D" />
      <circle cx="28" cy="28" r="26" fill="none" stroke="#fff" strokeWidth="6" strokeDasharray="9 18.2" />
      <circle cx="28" cy="28" r="16" fill="none" stroke="#fff" strokeWidth="1.5" />
      <path fill="#fff" d="M28 17c0 0-9 7.5-9 12a4.5 4.5 0 0 0 7.6 3.2L25.5 38h5l-1.1-5.8A4.5 4.5 0 0 0 37 29c0-4.5-9-12-9-12z" />
    </svg>
  )
}
