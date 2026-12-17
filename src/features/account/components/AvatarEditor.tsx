'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import Cropper, { type Area } from 'react-easy-crop'
import { Dialog } from '@base-ui/react/dialog'
import { Camera, Loader2, Minus, Plus, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'

import UserAvatar from '@/components/layout/UserAvatar'
import { IMAGE_BUCKET, imageObjectPath } from '@/features/images/constants'
import { newId } from '@/lib/id'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { AVATAR_SIZE } from '../avatar'
import { removeAvatar, setAvatar } from '../server/avatar-actions'

const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'
/** Foto original aceita antes de recortar e reduzir (fotos de celular têm 3–8 MB). */
const MAX_SOURCE_BYTES = 30 * 1024 * 1024

/**
 * Foto de perfil: escolher, recortar (arrastar e zoom, em círculo) e salvar. O recorte e a
 * redução para 256×256 acontecem no navegador; só o resultado (uns 20 KB) é enviado.
 */
export default function AvatarEditor({
  name,
  avatarUrl,
  hasCustomAvatar,
}: {
  name: string
  avatarUrl: string | null
  hasCustomAvatar: boolean
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [source, setSource] = useState<string | null>(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<Area | null>(null)
  const [saving, setSaving] = useState(false)
  // Prévia local logo depois de salvar (a página do servidor atualiza em seguida).
  const [preview, setPreview] = useState<string | null>(null)
  const [removing, startRemoving] = useTransition()

  // Libera as URLs locais das imagens.
  useEffect(() => () => void (source && URL.revokeObjectURL(source)), [source])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const onCropComplete = useCallback((_: Area, pixels: Area) => setArea(pixels), [])

  function pick(file: File | undefined) {
    if (!file) return
    if (!ACCEPT.split(',').includes(file.type)) {
      toast('Formato não aceito', { description: 'Use uma foto PNG, JPG, WebP ou GIF.', type: 'error' })
      return
    }
    if (file.size > MAX_SOURCE_BYTES) {
      toast('Foto grande demais', { description: 'Escolha uma imagem de até 30 MB.', type: 'error' })
      return
    }
    setCrop({ x: 0, y: 0 })
    setZoom(1)
    setSource(URL.createObjectURL(file))
  }

  async function save() {
    if (!source || !area) return
    if (!navigator.onLine) {
      toast('Sem conexão', { description: 'Conecte-se para trocar a foto.', type: 'error' })
      return
    }
    setSaving(true)
    try {
      const blob = await cropToSquare(source, area, AVATAR_SIZE)
      const supabase = createClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) throw new Error('sem sessão')

      const id = newId()
      const path = imageObjectPath(session.user.id, id)
      const { error } = await supabase.storage
        .from(IMAGE_BUCKET)
        .upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false })
      if (error) throw error

      const result = await setAvatar({ imageId: id })
      if (!result.ok) {
        await supabase.storage.from(IMAGE_BUCKET).remove([path])
        toast(result.message, { type: 'error' })
        return
      }
      setPreview(URL.createObjectURL(blob))
      setSource(null)
      toast('Foto atualizada')
    } catch {
      toast('Não foi possível enviar a foto', { description: 'Tente de novo em instantes.', type: 'error' })
    } finally {
      setSaving(false)
    }
  }

  function remove() {
    startRemoving(async () => {
      const result = await removeAvatar()
      if (!result.ok) {
        toast(result.message, { type: 'error' })
        return
      }
      setPreview(null)
      toast('Foto removida')
    })
  }

  const shownUrl = preview ?? avatarUrl
  const custom = preview !== null || hasCustomAvatar

  return (
    <>
      <div className="flex items-center gap-4">
        <motion.button
          type="button"
          onClick={() => inputRef.current?.click()}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          title="Trocar a foto"
          aria-label="Trocar a foto de perfil"
          className="group relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <motion.span key={shownUrl ?? 'iniciais'} initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="block">
            <UserAvatar name={name} avatarUrl={shownUrl} className="size-16 rounded-full text-lg" />
          </motion.span>
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
            <Camera size={18} />
          </span>
          <span className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground">
            <Camera size={11} />
          </span>
        </motion.button>
        <div className="flex flex-col items-start gap-1.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            {custom ? 'Trocar foto' : 'Escolher foto'}
          </button>
          {custom && (
            <button
              type="button"
              onClick={remove}
              disabled={removing}
              className="inline-flex items-center gap-1 px-1 text-xs text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
            >
              <Trash2 size={11} />
              {removing ? 'Removendo…' : 'Remover foto'}
            </button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>

      <Dialog.Root open={source !== null} onOpenChange={(open) => !open && !saving && setSource(null)}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
          <Dialog.Popup
            className={cn(
              'fixed top-1/2 left-1/2 z-[81] flex w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-2xl outline-none',
              'transition-[opacity,scale] duration-200 ease-out-soft data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0'
            )}
          >
            <div>
              <Dialog.Title className="text-base font-semibold text-foreground">Ajustar a foto</Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-muted-foreground">
                Arraste para posicionar e use o zoom para enquadrar.
              </Dialog.Description>
            </div>

            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black">
              {source && (
                <Cropper
                  image={source}
                  crop={crop}
                  zoom={zoom}
                  minZoom={1}
                  maxZoom={4}
                  aspect={1}
                  cropShape="round"
                  showGrid={false}
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={onCropComplete}
                />
              )}
            </div>

            <label className="flex items-center gap-2 text-muted-foreground">
              <Minus size={14} aria-hidden="true" />
              <input
                type="range"
                min={1}
                max={4}
                step={0.01}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Zoom"
                className="flex-1 accent-primary"
              />
              <Plus size={14} aria-hidden="true" />
            </label>

            <div className="flex justify-end gap-2">
              <Dialog.Close
                disabled={saving}
                className="rounded-md border border-border px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                Cancelar
              </Dialog.Close>
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving || !area}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-[opacity,scale] hover:opacity-90 active:scale-[0.97] disabled:opacity-60"
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                {saving ? 'Salvando…' : 'Salvar foto'}
              </button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}

/** Recorta a área escolhida e reduz para um quadrado `size`×`size` em JPEG. */
async function cropToSquare(src: string, area: Area, size: number): Promise<Blob> {
  const image = new Image()
  image.src = src
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas indisponível')
  // JPEG não tem transparência: fundo branco para PNGs transparentes.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, size, size)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('falha ao gerar a imagem'))), 'image/jpeg', 0.9)
  )
}
