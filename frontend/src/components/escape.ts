import { onBeforeUnmount, onMounted } from 'vue'

// A párbeszédablakok az Escape billentyűre bezárulnak
export function escaperaBezar(bezar: () => void) {
  const figyelo = (e: KeyboardEvent) => {
    if (e.key === 'Escape') bezar()
  }
  onMounted(() => document.addEventListener('keydown', figyelo))
  onBeforeUnmount(() => document.removeEventListener('keydown', figyelo))
}
