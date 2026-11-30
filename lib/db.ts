import { neon } from '@neondatabase/serverless'

// Driver HTTP do Neon: cada consulta é um único fetch (sem pool de conexões),
// ideal para funções serverless na Vercel.
export const sql = neon(process.env.DATABASE_URL!)
