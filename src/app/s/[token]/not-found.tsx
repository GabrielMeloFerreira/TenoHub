import Link from 'next/link'

/** Link inválido, nota na lixeira ou compartilhamento desligado pelo dono. */
export default function SharedNoteNotFound() {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-sm animate-rise flex-col justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-semibold text-foreground">Esta nota não está disponível</h1>
      <p className="text-sm text-muted-foreground">
        O link pode estar errado, ou quem compartilhou parou de compartilhar ou excluiu a nota.
      </p>
      <Link
        href="/"
        className="mx-auto rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
      >
        Ir para o Tenohub
      </Link>
    </div>
  )
}
