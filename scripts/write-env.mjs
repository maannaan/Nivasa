import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const status = execSync('./node_modules/.bin/supabase status -o env', { encoding: 'utf8' })
const values = Object.fromEntries(
  status
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const index = line.indexOf('=')
      return [line.slice(0, index), line.slice(index + 1).replaceAll('"', '')]
    }),
)

const url = values.API_URL || 'http://127.0.0.1:54321'
const anon = values.ANON_KEY || values.PUBLISHABLE_KEY
if (!anon) {
  console.error(status)
  throw new Error('Could not read local Supabase anon key')
}

const contents = `# Local development only. Do not commit secrets.
VITE_SUPABASE_URL=${url}
VITE_SUPABASE_ANON_KEY=${anon}
FILES_API_PORT=8787
SUPABASE_URL=${url}
SUPABASE_ANON_KEY=${anon}
S3_ENDPOINT=http://127.0.0.1:8333
S3_PUBLIC_ENDPOINT=http://127.0.0.1:8333
S3_REGION=us-east-1
S3_BUCKET=ghar-khata
S3_ACCESS_KEY=gharkhata
S3_SECRET_KEY=gharkhata-secret-change-me
S3_CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
`

writeFileSync('.env', contents)
console.log('Wrote .env from local Supabase status')
