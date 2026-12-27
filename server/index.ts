import { serve } from '@hono/node-server'
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { createClient } from '@supabase/supabase-js'
import { config } from 'dotenv'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'

config({ path: resolve(process.cwd(), '.env') })
config({ path: resolve(process.cwd(), '../.env') })

const port = Number(process.env.FILES_API_PORT || 8787)
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
const supabaseAnon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
const bucket = process.env.S3_BUCKET || 'ghar-khata'
const publicEndpoint = process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT || 'http://127.0.0.1:8333'

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
const maxBytes = 10 * 1024 * 1024

const s3 = new S3Client({
  region: process.env.S3_REGION || 'us-east-1',
  endpoint: publicEndpoint,
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY || '',
    secretAccessKey: process.env.S3_SECRET_KEY || '',
  },
})

const app = new Hono()
app.use(
  '*',
  cors({
    origin: ['http://127.0.0.1:5173', 'http://localhost:5173'],
    allowHeaders: ['Authorization', 'Content-Type'],
  }),
)

app.get('/api/health', (c) => c.json({ ok: true }))

async function requireMember(authHeader: string | undefined, billId: string) {
  if (!authHeader?.startsWith('Bearer ')) {
    throw Object.assign(new Error('Sign in required'), { status: 401 })
  }
  const token = authHeader.slice(7)
  const supabase = createClient(supabaseUrl, supabaseAnon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: userData, error: userError } = await supabase.auth.getUser(token)
  if (userError || !userData.user) {
    throw Object.assign(new Error('Invalid session'), { status: 401 })
  }
  const { data: bill, error: billError } = await supabase
    .from('bills')
    .select('id, household_id')
    .eq('id', billId)
    .maybeSingle()
  if (billError || !bill) {
    throw Object.assign(new Error('Bill not found'), { status: 404 })
  }
  return { supabase, user: userData.user, bill }
}

app.post('/api/files/upload-url', async (c) => {
  try {
    const body = await c.req.json<{ billId: string; fileName: string; contentType: string; size: number }>()
    if (!allowedTypes.has(body.contentType)) {
      return c.json({ error: 'Only JPEG, PNG, WebP, and PDF files are allowed' }, 400)
    }
    if (!body.size || body.size > maxBytes) {
      return c.json({ error: 'File must be 10 MB or smaller' }, 400)
    }
    const { bill } = await requireMember(c.req.header('Authorization'), body.billId)
    const safeName = body.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
    const objectKey = `${bill.household_id}/bills/${bill.id}/${randomUUID()}-${safeName}`
    const uploadUrl = await getSignedUrl(
      s3,
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        ContentType: body.contentType,
      }),
      { expiresIn: 120 },
    )
    return c.json({ uploadUrl, objectKey })
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500
    return c.json({ error: error instanceof Error ? error.message : 'Upload failed' }, status)
  }
})

app.post('/api/files/complete', async (c) => {
  try {
    const body = await c.req.json<{
      billId: string
      objectKey: string
      fileName: string
      contentType: string
      size: number
    }>()
    const { supabase, user, bill } = await requireMember(c.req.header('Authorization'), body.billId)
    if (!body.objectKey.startsWith(`${bill.household_id}/bills/${bill.id}/`)) {
      return c.json({ error: 'Invalid object key' }, 400)
    }
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: body.objectKey }))
    const { error } = await supabase.from('bill_files').insert({
      household_id: bill.household_id,
      bill_id: bill.id,
      bucket,
      object_key: body.objectKey,
      file_name: body.fileName,
      content_type: body.contentType,
      size_bytes: body.size,
      uploaded_by: user.id,
    })
    if (error) return c.json({ error: error.message }, 400)
    return c.json({ ok: true })
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500
    return c.json({ error: error instanceof Error ? error.message : 'Could not save file' }, status)
  }
})

app.get('/api/files/:id/download-url', async (c) => {
  try {
    const authHeader = c.req.header('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return c.json({ error: 'Sign in required' }, 401)
    }
    const token = authHeader.slice(7)
    const supabase = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    })
    const { data: userData, error: userError } = await supabase.auth.getUser(token)
    if (userError || !userData.user) return c.json({ error: 'Invalid session' }, 401)

    const { data: file, error } = await supabase.from('bill_files').select('*').eq('id', c.req.param('id')).maybeSingle()
    if (error || !file) return c.json({ error: 'File not found' }, 404)

    const downloadUrl = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: file.bucket,
        Key: file.object_key,
      }),
      { expiresIn: 120 },
    )
    return c.json({ downloadUrl })
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'Could not open file' }, 500)
  }
})

serve({ fetch: app.fetch, port }, () => {
  console.log(`Files API listening on http://127.0.0.1:${port}`)
})
