import { Env, getSupabaseAdmin } from '../lib/supabase'
import { jsonResponse, errorResponse } from '../lib/cors'

const DAY_MAP: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

function getCurrentCentralTime(): { day: number; time: string } {
  const now = new Date()
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now)

  const get = (type: string) => parts.find(p => p.type === type)?.value ?? ''
  const hour = get('hour') === '24' ? '00' : get('hour')
  return {
    day: DAY_MAP[get('weekday')] ?? 0,
    time: `${hour}:${get('minute')}`,
  }
}

export async function handleRedemptions(
  request: Request,
  env: Env,
  userId?: string,
  subPath?: string
): Promise<Response> {
  if (!userId) return errorResponse('Unauthorized', 401)

  const supabase = getSupabaseAdmin(env)
  const method = request.method

  // POST /redemptions/scan - business scans student pass QR
  if (method === 'POST' && subPath === 'scan') {
    const body = await request.json() as { student_id: string }
    const { student_id } = body

    if (!student_id) return errorResponse('student_id is required')

    // Verify the scanner is a business owner
    const { data: business, error: bizErr } = await supabase
      .from('businesses')
      .select('id, name')
      .eq('owner_id', userId)
      .single()

    if (bizErr || !business) return errorResponse('Only businesses can scan QR codes', 403)

    // Verify student exists
    const { data: student, error: stuErr } = await supabase
      .from('profiles')
      .select('id, full_name')
      .eq('id', student_id)
      .eq('role', 'student')
      .single()

    if (stuErr || !student) return errorResponse('Student not found', 404)

    // Get active deals for this business
    const { data: deals, error: dealErr } = await supabase
      .from('deals')
      .select('id, title, discount_value, deal_type, valid_days, valid_start_time, valid_end_time')
      .eq('business_id', business.id)
      .eq('is_active', true)

    if (dealErr) return errorResponse(dealErr.message)
    if (!deals || deals.length === 0) {
      return jsonResponse({ success: false, message: 'No active deals for this business' })
    }

    // Find a deal matching current Central Time window
    const { day: currentDay, time: currentTime } = getCurrentCentralTime()
    const activeDeal = deals.find(d => {
      const days = (d.valid_days as number[]) ?? []
      const start = (d.valid_start_time as string).slice(0, 5)
      const end = (d.valid_end_time as string).slice(0, 5)
      return days.includes(currentDay) && currentTime >= start && currentTime <= end
    })

    if (!activeDeal) {
      return jsonResponse({ success: false, message: 'No deal is active at this time' })
    }

    // Check if student already redeemed this deal
    const { data: existing } = await supabase
      .from('redemptions')
      .select('id')
      .eq('deal_id', activeDeal.id)
      .eq('student_id', student_id)
      .maybeSingle()

    if (existing) {
      return jsonResponse({ success: false, message: 'Student has already redeemed this deal' })
    }

    // Record the redemption
    const { data: redemption, error: redErr } = await supabase
      .from('redemptions')
      .insert({
        deal_id: activeDeal.id,
        student_id,
        qr_scan_code: student_id,
        points_earned: 10,
      })
      .select()
      .single()

    if (redErr) {
      if (redErr.code === '23505') return jsonResponse({ success: false, message: 'Already redeemed' })
      return errorResponse(redErr.message)
    }

    return jsonResponse({ success: true, deal: activeDeal, student, redemption })
  }

  // GET /redemptions/my - student gets their redemption history
  if (method === 'GET' && subPath === 'my') {
    const { data, error } = await supabase
      .from('redemptions')
      .select('*, deals(id, title, description, businesses(id, name))')
      .eq('student_id', userId)
      .order('redeemed_at', { ascending: false })

    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  // GET /redemptions/business - business gets redemption history for their deals
  if (method === 'GET' && subPath === 'business') {
    const { data: business, error: bizErr } = await supabase
      .from('businesses')
      .select('id')
      .eq('owner_id', userId)
      .single()

    if (bizErr || !business) return errorResponse('Business profile not found', 403)

    const { data, error } = await supabase
      .from('redemptions')
      .select('*, deals(id, title), profiles(id, full_name, email)')
      .eq('deals.business_id', business.id)
      .order('redeemed_at', { ascending: false })

    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  return errorResponse('Route not found', 404)
}
