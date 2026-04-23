import { Env, getSupabaseAdmin } from '../lib/supabase'
import { jsonResponse, errorResponse } from '../lib/cors'

interface BusinessInfo {
  id: string
  name: string
  lat: number | null
  lng: number | null
  address: string | null
}

interface HeatmapEntry {
  business_id: string
  name: string
  lat: number | null
  lng: number | null
  address: string | null
  checkin_count: number
}

export async function handleHeatmap(
  request: Request,
  env: Env,
  _userId?: string
): Promise<Response> {
  if (request.method !== 'GET') return errorResponse('Method not allowed', 405)

  const supabase = getSupabaseAdmin(env)

  // Aggregate check-ins in the last 2 hours per business
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()

  const { data, error } = await supabase
    .from('checkins')
    .select('business_id, businesses(id, name, lat, lng, address)')
    .gte('created_at', twoHoursAgo)

  if (error) return errorResponse(error.message)

  // Aggregate counts per business
  const aggregated = new Map<string, HeatmapEntry>()

  for (const row of data ?? []) {
    if (!row.business_id) continue

    // supabase returns the joined row as an object (not array) for foreign key joins
    const rawBusiness = row.businesses
    if (!rawBusiness) continue

    // Cast safely - supabase returns the single related record as an object
    const bArr = Array.isArray(rawBusiness) ? rawBusiness : [rawBusiness]
    const b = bArr[0] as BusinessInfo | undefined
    if (!b) continue

    const existing = aggregated.get(row.business_id)
    if (existing) {
      existing.checkin_count++
    } else {
      aggregated.set(row.business_id, {
        business_id: row.business_id,
        name: b.name,
        lat: b.lat,
        lng: b.lng,
        address: b.address,
        checkin_count: 1,
      })
    }
  }

  return jsonResponse(Array.from(aggregated.values()))
}
