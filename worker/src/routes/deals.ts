import { Env, getSupabaseAdmin } from '../lib/supabase'
import { jsonResponse, errorResponse } from '../lib/cors'

export async function handleDeals(
  request: Request,
  env: Env,
  userId?: string,
  dealId?: string
): Promise<Response> {
  const supabase = getSupabaseAdmin(env)
  const method = request.method
  const url = new URL(request.url)

  // GET /deals/:id
  if (method === 'GET' && dealId) {
    const { data, error } = await supabase
      .from('deals')
      .select('*, businesses(id, name, logo_url, address)')
      .eq('id', dealId)
      .single()

    if (error) return errorResponse(error.message, 404)
    return jsonResponse(data)
  }

  // GET /deals
  if (method === 'GET') {
    let query = supabase
      .from('deals')
      .select('*, businesses(id, name, logo_url, address)')
      .eq('is_active', true)
      .order('created_at', { ascending: false })

    const businessId = url.searchParams.get('business_id')
    const category = url.searchParams.get('category')

    if (businessId) query = query.eq('business_id', businessId)
    if (category) query = query.eq('category', category)

    const { data, error } = await query
    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  // POST /deals (business only)
  if (method === 'POST') {
    if (!userId) return errorResponse('Unauthorized', 401)

    const body = await request.json() as Record<string, unknown>

    // Look up business by owner user id
    const { data: business, error: bizErr } = await supabase
      .from('businesses')
      .select('id')
      .eq('owner_id', userId)
      .single()

    if (bizErr || !business) return errorResponse('Business profile not found', 403)

    const { data, error } = await supabase
      .from('deals')
      .insert({ ...body, business_id: business.id, is_active: true })
      .select()
      .single()

    if (error) return errorResponse(error.message)
    return jsonResponse(data, 201)
  }

  // PUT /deals/:id (business only, own deals)
  if (method === 'PUT' && dealId) {
    if (!userId) return errorResponse('Unauthorized', 401)

    const { data: business, error: bizErr } = await supabase
      .from('businesses')
      .select('id')
      .eq('owner_id', userId)
      .single()

    if (bizErr || !business) return errorResponse('Business profile not found', 403)

    const body = await request.json() as Record<string, unknown>

    const { data, error } = await supabase
      .from('deals')
      .update(body)
      .eq('id', dealId)
      .eq('business_id', business.id)
      .select()
      .single()

    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  // DELETE /deals/:id (business only, own deals)
  if (method === 'DELETE' && dealId) {
    if (!userId) return errorResponse('Unauthorized', 401)

    const { data: business, error: bizErr } = await supabase
      .from('businesses')
      .select('id')
      .eq('owner_id', userId)
      .single()

    if (bizErr || !business) return errorResponse('Business profile not found', 403)

    const { error } = await supabase
      .from('deals')
      .delete()
      .eq('id', dealId)
      .eq('business_id', business.id)

    if (error) return errorResponse(error.message)
    return jsonResponse({ success: true })
  }

  return errorResponse('Method not allowed', 405)
}
