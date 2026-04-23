import { getSupabaseAdmin, Env } from './supabase'
import { errorResponse } from './cors'

export async function requireAuth(
  request: Request,
  env: Env
): Promise<{ userId: string } | Response> {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return errorResponse('Missing or invalid Authorization header', 401)
  }

  const token = authHeader.slice('Bearer '.length)
  const supabase = getSupabaseAdmin(env)

  const { data, error } = await supabase.auth.getUser(token)

  if (error || !data.user) {
    return errorResponse('Invalid or expired token', 401)
  }

  return { userId: data.user.id }
}

export function isAuthResult(
  result: { userId: string } | Response
): result is { userId: string } {
  return !(result instanceof Response)
}
