import { Env, getSupabaseAdmin } from '../lib/supabase'
import { jsonResponse, errorResponse } from '../lib/cors'

const MAX_CHECKIN_DISTANCE_METERS = 200

function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000 // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export async function handleCheckins(
  request: Request,
  env: Env,
  userId?: string,
  subPath?: string
): Promise<Response> {
  if (!userId) return errorResponse('Unauthorized', 401)

  const supabase = getSupabaseAdmin(env)
  const method = request.method

  // POST /checkins - student checks in at a business
  if (method === 'POST' && !subPath) {
    const body = await request.json() as {
      business_id: string
      lat: number
      lng: number
    }

    const { business_id, lat, lng } = body

    if (!business_id || lat == null || lng == null) {
      return errorResponse('business_id, lat, and lng are required')
    }

    // Get business location
    const { data: business, error: bizErr } = await supabase
      .from('businesses')
      .select('id, name, lat, lng')
      .eq('id', business_id)
      .single()

    if (bizErr || !business) return errorResponse('Business not found', 404)

    // Validate proximity if business has coordinates
    if (business.lat != null && business.lng != null) {
      const distance = haversineDistance(lat, lng, business.lat, business.lng)
      if (distance > MAX_CHECKIN_DISTANCE_METERS) {
        return errorResponse(
          `You must be within ${MAX_CHECKIN_DISTANCE_METERS}m of the business to check in`,
          400
        )
      }
    }

    // Prevent duplicate check-ins within 30 minutes
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString()
    const { count } = await supabase
      .from('checkins')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('business_id', business_id)
      .gte('created_at', thirtyMinutesAgo)

    if ((count ?? 0) > 0) {
      return errorResponse('Already checked in at this business recently', 400)
    }

    const { data, error } = await supabase
      .from('checkins')
      .insert({
        user_id: userId,
        business_id,
        lat,
        lng,
      })
      .select()
      .single()

    if (error) return errorResponse(error.message)
    return jsonResponse(data, 201)
  }

  // GET /checkins/my - get my check-in history
  if (method === 'GET' && subPath === 'my') {
    const { data, error } = await supabase
      .from('checkins')
      .select('*, businesses(id, name, logo_url, address)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  return errorResponse('Route not found', 404)
}
