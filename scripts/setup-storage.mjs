import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const require = createRequire(resolve(process.cwd(), 'server/package.json'))
const {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  S3Client,
} = require('@aws-sdk/client-s3')

function loadEnv() {
  try {
    const text = readFileSync(resolve(process.cwd(), '.env'), 'utf8')
    for (const line of text.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const index = trimmed.indexOf('=')
      if (index === -1) continue
      const key = trimmed.slice(0, index)
      const value = trimmed.slice(index + 1)
      if (!process.env[key]) process.env[key] = value
    }
  } catch {
    // .env is created by scripts/write-env.mjs
  }
}

loadEnv()

const endpoint = process.env.S3_ENDPOINT || 'http://127.0.0.1:8333'
const bucket = process.env.S3_BUCKET || 'ghar-khata'
const origins = (process.env.S3_CORS_ORIGINS || 'http://127.0.0.1:5173,http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const client = new S3Client({
  region: process.env.S3_REGION || 'us-east-1',
  endpoint,
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY || 'gharkhata',
    secretAccessKey: process.env.S3_SECRET_KEY || 'gharkhata-secret-change-me',
  },
})

async function waitForStorage() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await fetch(endpoint)
      return
    } catch {
      await new Promise((resolveWait) => setTimeout(resolveWait, 1000))
    }
  }
  throw new Error(`SeaweedFS S3 is not reachable at ${endpoint}`)
}

await waitForStorage()

try {
  await client.send(new HeadBucketCommand({ Bucket: bucket }))
  console.log(`Bucket ${bucket} already exists`)
} catch {
  await client.send(new CreateBucketCommand({ Bucket: bucket }))
  console.log(`Created bucket ${bucket}`)
}

await client.send(
  new PutBucketCorsCommand({
    Bucket: bucket,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: origins,
          AllowedMethods: ['GET', 'PUT', 'HEAD'],
          AllowedHeaders: ['*'],
          ExposeHeaders: ['ETag'],
          MaxAgeSeconds: 3000,
        },
      ],
    },
  }),
)

console.log('SeaweedFS bucket and CORS are ready')
