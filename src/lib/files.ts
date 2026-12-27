import { supabase } from './supabase'

async function authHeader(): Promise<HeadersInit> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Please sign in again')
  return { Authorization: `Bearer ${token}` }
}

export async function uploadBillFile(billId: string, file: File): Promise<void> {
  const headers = await authHeader()
  const signed = await fetch('/api/files/upload-url', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      billId,
      fileName: file.name,
      contentType: file.type,
      size: file.size,
    }),
  })
  const payload = await signed.json()
  if (!signed.ok) throw new Error(payload.error || 'Could not start upload')

  const put = await fetch(payload.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  })
  if (!put.ok) throw new Error('Upload to storage failed')

  const complete = await fetch('/api/files/complete', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      billId,
      objectKey: payload.objectKey,
      fileName: file.name,
      contentType: file.type,
      size: file.size,
    }),
  })
  const completePayload = await complete.json()
  if (!complete.ok) throw new Error(completePayload.error || 'Could not save file record')
}

export async function getBillFileUrl(fileId: string): Promise<string> {
  const headers = await authHeader()
  const response = await fetch(`/api/files/${fileId}/download-url`, { headers })
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error || 'Could not open file')
  return payload.downloadUrl as string
}
