import AuthForm from '@/features/auth/components/AuthForm'
import type { NoticeData } from '@/features/auth/components/form'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ registered?: string; reset?: string; error?: string; conta?: string }>
}) {
  const sp = await searchParams

  const notice: NoticeData | null =
    sp.registered === 'confirm'
      ? {
          type: 'success',
          text: 'Pronto! Se este e-mail ainda não tinha conta, enviamos um link para confirmar: abra-o e depois faça login. Se você já tinha conta, é só entrar (ou usar "Esqueci minha senha").',
        }
      : sp.registered
        ? { type: 'success', text: 'Conta criada com sucesso! Faça login para continuar.' }
        : sp.reset
          ? { type: 'success', text: 'Senha alterada com sucesso! Faça login com a nova senha.' }
          : sp.error
            ? { type: 'error', text: 'Não foi possível autenticar. Tente novamente.' }
            : sp.conta === 'excluida'
              ? { type: 'success', text: 'Sua conta e todos os seus dados foram excluídos. Obrigado por ter usado o Tenohub.' }
              : null

  return <AuthForm mode="login" notice={notice} />
}
