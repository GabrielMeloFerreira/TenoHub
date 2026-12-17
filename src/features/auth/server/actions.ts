'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import { requireUser } from '@/server/auth'
import { siteUrl } from '@/server/site-url'
import {
  emailSchema,
  loginSchema,
  newPasswordSchema,
  profileSchema,
  signupSchema,
} from '../schema'

export type AuthState = { error?: string; success?: string } | null

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) return { error: 'E-mail ou senha inválidos.' }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) {
    if (/email not confirmed/i.test(error.message)) {
      return { error: 'Confirme seu e-mail pelo link que enviamos antes de entrar.' }
    }
    return { error: 'E-mail ou senha incorretos.' }
  }

  redirect('/')
}

export async function signup(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = signupSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { emailRedirectTo: `${await siteUrl()}/auth/callback` },
  })

  // E-mail já cadastrado responde igual a um cadastro novo: dizer "já existe" deixaria
  // qualquer um descobrir quem usa o app. A mensagem do login cobre os dois casos.
  if (error) {
    if (/already registered/i.test(error.message)) redirect('/login?registered=confirm')
    if (/rate limit/i.test(error.message)) {
      return { error: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }
    }
    return { error: 'Não foi possível criar a conta. Tente novamente.' }
  }
  if (data.user && data.user.identities?.length === 0) {
    redirect('/login?registered=confirm')
  }

  // Sem sessão = o projeto exige confirmação de e-mail antes do primeiro login.
  const needsConfirmation = !data.session
  await supabase.auth.signOut()
  redirect(needsConfirmation ? '/login?registered=confirm' : '/login?registered=1')
}

export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = emailSchema.safeParse(formData.get('email'))
  if (!parsed.success) return { error: 'E-mail inválido.' }

  const supabase = await createClient()
  // O resultado é ignorado de propósito: a resposta é a mesma exista ou não a conta,
  // para não revelar quais e-mails estão cadastrados.
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
  })

  redirect('/forgot-password?sent=1')
}

export async function updatePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = newPasswordSchema.safeParse({
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) {
    if (/different from the old/i.test(error.message)) {
      return { error: 'A nova senha precisa ser diferente da atual.' }
    }
    return { error: 'Não foi possível alterar a senha. Tente novamente.' }
  }

  await supabase.auth.signOut()
  redirect('/login?reset=1')
}

/** Nome de exibição (user_metadata.name). */
export async function updateProfile(_prev: AuthState, formData: FormData): Promise<AuthState> {
  await requireUser()
  const parsed = profileSchema.safeParse({ name: formData.get('name') })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ data: { name: parsed.data.name } })
  if (error) return { error: 'Não foi possível salvar. Tente novamente.' }
  // Recarrega os dados do servidor (o nome aparece na barra lateral).
  revalidatePath('/', 'layout')
  return { success: 'Nome atualizado.' }
}

export async function signInWithGoogle() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${await siteUrl()}/auth/callback` },
  })
  if (error || !data.url) redirect('/login?error=oauth')
  redirect(data.url)
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
