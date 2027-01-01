let nextToast = 0

export function useToast() {
  const toasts = useState<Array<{ id: number; message: string; kind?: string }>>('sn-toasts', () => [])

  function remove(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  function toast(message: string, kind = 'info', duration = 3200) {
    const id = ++nextToast
    toasts.value = [...toasts.value, { id, message, kind }]
    if (import.meta.client) setTimeout(() => remove(id), duration)
  }

  return { toasts, toast, remove }
}
