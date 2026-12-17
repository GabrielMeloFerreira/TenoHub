import {
  DEFAULT_APPEARANCE,
  THEMES,
  accentHex,
  parseAppearance,
  themeById,
  type Appearance,
  type ThemeId,
} from './catalog'

/*
 * Aplica a aparência no <html>: classe `dark`, data-theme, data-accent (+ --accent-base),
 * tamanho da fonte e fonte do editor. O mesmo algoritmo roda antes da pintura no
 * script inline (appearanceScript), lendo o cache do localStorage.
 */

const STORAGE_KEY = 'tenohub-appearance'

/** Luminância relativa (WCAG) de uma cor #rrggbb. */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Texto sobre o acento: escuro em cores claras, branco nas demais. */
export function accentForeground(hex: string): string {
  return luminance(hex) > 0.3 ? '#1c160e' : '#ffffff'
}

export function resolveTheme(a: Appearance): ThemeId {
  if (a.theme !== 'system') return a.theme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'paper'
}

/**
 * Roda `update` dentro de uma View Transition (fade entre o antes e o depois), onde o
 * navegador suporta e o usuário não pediu para reduzir movimento.
 */
export function withViewTransition(update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update()
    return
  }
  doc.startViewTransition(update)
}

export function applyAppearance(a: Appearance) {
  const root = document.documentElement
  const theme = themeById(resolveTheme(a))
  root.classList.toggle('dark', theme.mode === 'dark')
  root.dataset.theme = theme.id
  if ('gradient' in theme) root.dataset.gradient = ''
  else delete root.dataset.gradient

  const hex = accentHex(a)
  if (hex) {
    root.dataset.accent = ''
    root.style.setProperty('--accent-base', hex)
    root.style.setProperty('--accent-fg', accentForeground(hex))
  } else {
    delete root.dataset.accent
    root.style.removeProperty('--accent-base')
    root.style.removeProperty('--accent-fg')
  }

  syncThemeColor(theme)

  root.style.fontSize = a.fontScale === 1 ? '' : `${a.fontScale * 100}%`
  // A fonte em si é aplicada pelo CSS do editor (features/notes/editor.css).
  if (a.editorFont === 'sans') delete root.dataset.editorFont
  else root.dataset.editorFont = a.editorFont
}

/**
 * Cor da barra do navegador / do app instalado (<meta name="theme-color">) igual ao
 * fundo do tema escolhido, e não ao claro/escuro do sistema. Os temas com gradiente
 * usam a cor base do gradiente.
 */
function syncThemeColor(theme: ReturnType<typeof themeById>) {
  const color =
    'swatch' in theme
      ? theme.swatch[0]
      : getComputedStyle(document.documentElement).getPropertyValue('--app-base').trim()
  if (!color) return
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
  if (metas.length === 0) {
    const meta = document.createElement('meta')
    meta.name = 'theme-color'
    meta.content = color
    document.head.appendChild(meta)
    return
  }
  // O Next gera uma por esquema (media); todas passam a seguir o tema do app.
  metas.forEach((meta) => meta.setAttribute('content', color))
}

export function readCachedAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? parseAppearance(JSON.parse(raw)) : DEFAULT_APPEARANCE
  } catch {
    return DEFAULT_APPEARANCE
  }
}

export function writeCachedAppearance(a: Appearance) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(a))
  } catch {
    // modo privado sem storage: vale só nesta aba
  }
}

/**
 * Script inline do <head>: aplica a aparência salva antes de o React carregar, sem
 * "piscar" o tema padrão. Mantém a mesma lógica de applyAppearance.
 */
export const appearanceScript = `(function(){try{
var d=document.documentElement,a=JSON.parse(localStorage.getItem('${STORAGE_KEY}')||'{}');
var T=${JSON.stringify(Object.fromEntries(THEMES.map((t) => [t.id, [t.mode, 'gradient' in t ? 1 : 0]])))};
var A=${JSON.stringify({ terracotta: '#C2632B', blue: '#4C79C9', green: '#3A9A63', violet: '#855DBF', red: '#D14C36' })};
var t=a.theme||'${DEFAULT_APPEARANCE.theme}';
if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'paper';
if(!T[t])t='${DEFAULT_APPEARANCE.theme}';
d.classList.toggle('dark',T[t][0]==='dark');d.dataset.theme=t;if(T[t][1])d.dataset.gradient='';
var h=a.accent==='custom'?a.customAccent:A[a.accent];
if(h&&/^#[0-9a-fA-F]{6}$/.test(h)){d.dataset.accent='';d.style.setProperty('--accent-base',h);
var L=[1,3,5].map(function(i){var c=parseInt(h.slice(i,i+2),16)/255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4)});
d.style.setProperty('--accent-fg',(0.2126*L[0]+0.7152*L[1]+0.0722*L[2])>0.3?'#1c160e':'#ffffff');}
if(typeof a.fontScale==='number'&&a.fontScale!==1&&a.fontScale>=0.85&&a.fontScale<=1.2)d.style.fontSize=(a.fontScale*100)+'%';
if(a.editorFont==='serif'||a.editorFont==='mono')d.dataset.editorFont=a.editorFont;
}catch(e){}})();`
