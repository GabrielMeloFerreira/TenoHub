import { describe, expect, it } from 'vitest'

import { avatarUrlFrom, customAvatarId } from './avatar'

const ID = '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'

describe('foto de perfil', () => {
  it('a escolhida no app vale mais que a do Google', () => {
    expect(avatarUrlFrom({ custom_avatar: ID, avatar_url: 'https://lh3.googleusercontent.com/x' })).toBe(`/api/images/${ID}`)
  })

  it('sem foto própria, usa a do Google (só https)', () => {
    expect(avatarUrlFrom({ picture: 'https://lh3.googleusercontent.com/x' })).toBe('https://lh3.googleusercontent.com/x')
    expect(avatarUrlFrom({ avatar_url: 'javascript:alert(1)' })).toBeNull()
    expect(avatarUrlFrom({})).toBeNull()
    expect(avatarUrlFrom(null)).toBeNull()
  })

  it('ignora um custom_avatar que não é um id de imagem', () => {
    expect(customAvatarId({ custom_avatar: '../../outra-pessoa/foto' })).toBeNull()
    expect(customAvatarId({ custom_avatar: ID.toUpperCase() })).toBe(ID)
  })
})
