'use client'

/** Imagens com spoiler na nota compartilhada: borradas até clicar, como no editor. */
export default function SpoilerReveal({ children }: { children: React.ReactNode }) {
  return (
    <div
      onClick={(e) => {
        const button = (e.target as HTMLElement).closest('.note-image-spoiler')
        if (!button) return
        button.closest('figure')?.removeAttribute('data-spoiler')
        button.remove()
      }}
    >
      {children}
    </div>
  )
}
