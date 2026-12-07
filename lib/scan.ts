const MAX_SIDE = 2000

/** Reduz a foto: fotos da galeria podem passar do limite de envio da Vercel (4,5 MB). */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    // onload em vez de decode(): decode() pode ficar pendente com a página em segundo plano
    await new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = reject
      img.src = url
    })
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.fillStyle = '#fff' // JPEG não tem transparência
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob ?? file
  } catch {
    return file // formato que o navegador não abre: envia o original
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Envia a foto da lista e devolve os itens lidos. */
export async function scanList(file: File): Promise<unknown[]> {
  const fd = new FormData()
  fd.append('image', await shrink(file), 'lista.jpg')
  const res = await fetch('/api/ocr', { method: 'POST', body: fd })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.items) throw new Error(data.error ?? 'Erro ao processar a imagem. Tente novamente.')
  return data.items
}
