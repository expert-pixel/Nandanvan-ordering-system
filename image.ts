import { supabase } from './supabase'

/** Shrinks a photo in the browser (max 900px) so uploads are small and pages load fast, then uploads it. */
export async function uploadImage(file: File, restaurantId: string, maxSize = 900): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Image processing is not supported in this browser.')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const isPng = file.type === 'image/png'
  const blob: Blob = await new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not process image.'))), isPng ? 'image/png' : 'image/jpeg', 0.85))
  const path = `${restaurantId}/${crypto.randomUUID()}.${isPng ? 'png' : 'jpg'}`
  const { error } = await supabase.storage.from('restaurant-assets').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' })
  if (error) throw error
  return supabase.storage.from('restaurant-assets').getPublicUrl(path).data.publicUrl
}
