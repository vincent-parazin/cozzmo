import { Env, getSupabaseAdmin } from '../lib/supabase'
import { jsonResponse, errorResponse } from '../lib/cors'

export async function handleBusinesses(
  request: Request,
  env: Env,
  userId?: string,
  subPath?: string
): Promise<Response> {
  const supabase = getSupabaseAdmin(env)
  const method = request.method

  // POST /businesses - create business profile
  if (method === 'POST' && !subPath) {
    if (!userId) return errorResponse('Unauthorized', 401)

    const { data: existing } = await supabase
      .from('businesses')
      .select('id')
      .eq('owner_id', userId)
      .maybeSingle()

    if (existing) return errorResponse('Business profile already exists', 400)

    const body = await request.json() as Record<string, unknown>
    delete body['owner_id']
    delete body['is_verified']

    const { data, error } = await supabase
      .from('businesses')
      .insert({ ...body, owner_id: userId })
      .select()
      .single()

    if (error) return errorResponse(error.message)
    return jsonResponse(data, 201)
  }

  // GET /businesses - list all businesses
  if (method === 'GET' && !subPath) {
    const { data, error } = await supabase
      .from('businesses')
      .select('id, name, description, logo_url, address, lat, lng, category, is_verified')
      .order('name', { ascending: true })

    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  // PUT /businesses/profile - update own business profile
  if (method === 'PUT' && subPath === 'profile') {
    if (!userId) return errorResponse('Unauthorized', 401)

    const body = await request.json() as Record<string, unknown>

    // Disallow overriding owner_id or is_verified
    delete body['owner_id']
    delete body['is_verified']

    const { data, error } = await supabase
      .from('businesses')
      .update(body)
      .eq('owner_id', userId)
      .select()
      .single()

    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  // GET /businesses/:id - get business profile + their active deals
  if (method === 'GET' && subPath) {
    const businessId = subPath

    const [businessRes, dealsRes] = await Promise.all([
      supabase
        .from('businesses')
        .select('id, name, description, logo_url, address, lat, lng, category, is_verified')
        .eq('id', businessId)
        .single(),
      supabase
        .from('deals')
        .select('*')
        .eq('business_id', businessId)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
    ])

    if (businessRes.error) return errorResponse(businessRes.error.message, 404)

    return jsonResponse({
      business: businessRes.data,
      deals: dealsRes.data ?? [],
    })
  }

  return errorResponse('Route not found', 404)
}
