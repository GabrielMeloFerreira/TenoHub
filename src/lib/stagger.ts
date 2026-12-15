/*
 * Cascata de entrada das listas (classe `.stagger` no globals.css): os itens entram um
 * depois do outro, mas só logo que a lista aparece. Use os três juntos:
 *
 *   <ul ref={staggerRef} data-entering="" className="stagger …">
 *
 * O atributo vem já no HTML (inclusive no do servidor), então os atrasos valem desde o
 * primeiro quadro; o ref o retira quando a entrada acabou. Itens adicionados depois
 * (nova nota, tarefa solta numa coluna) entram na hora, sem esperar a vez.
 *
 * Por que não só CSS: uma variável animada não pode alimentar `animation-delay` (a
 * especificação descarta o valor), então a "janela" de entrada precisa deste timer.
 */

/** Maior atraso (280 ms) + duração (340 ms) da entrada, com folga. */
const ENTER_WINDOW_MS = 700

export function staggerRef(el: HTMLElement | null) {
  if (!el) return
  const timer = setTimeout(() => el.removeAttribute('data-entering'), ENTER_WINDOW_MS)
  return () => clearTimeout(timer)
}
