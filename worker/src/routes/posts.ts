import { Env, getSupabaseAdmin } from '../lib/supabase'
import { jsonResponse, errorResponse } from '../lib/cors'

export async function handlePosts(
  request: Request,
  env: Env,
  userId?: string,
  postId?: string
): Promise<Response> {
  const supabase = getSupabaseAdmin(env)
  const method = request.method
  const url = new URL(request.url)

  // GET /posts - get feed of recent posts
  if (method === 'GET') {
    const limit = Math.min(parseInt(url.searchParams.get('limit') ?? '20'), 100)
    const offset = parseInt(url.searchParams.get('offset') ?? '0')

    const { data, error } = await supabase
      .from('posts')
      .select('*, profiles(id, full_name, avatar_url), businesses(id, name)')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  // POST /posts - create a post
  if (method === 'POST') {
    if (!userId) return errorResponse('Unauthorized', 401)

    const body = await request.json() as {
      image_url: string
      caption?: string
      business_id?: string
    }

    const { image_url, caption, business_id } = body

    if (!image_url) return errorResponse('image_url is required')

    const { data, error } = await supabase
      .from('posts')
      .insert({
        user_id: userId,
        image_url,
        caption: caption ?? null,
        business_id: business_id ?? null,
      })
      .select()
      .single()

    if (error) return errorResponse(error.message)
    return jsonResponse(data, 201)
  }

  // DELETE /posts/:id - delete own post
  if (method === 'DELETE' && postId) {
    if (!userId) return errorResponse('Unauthorized', 401)

    const { error } = await supabase
      .from('posts')
      .delete()
      .eq('id', postId)
      .eq('user_id', userId)

    if (error) return errorResponse(error.message)
    return jsonResponse({ success: true })
  }

  return errorResponse('Method not allowed', 405)
}
