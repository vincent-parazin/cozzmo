import { Env, getSupabaseAdmin } from '../lib/supabase'
import { jsonResponse, errorResponse } from '../lib/cors'

function generateScanCode(): string {
  const array = new Uint8Array(16)
  crypto.getRandomValues(array)
  return Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('')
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

  // POST /redemptions/generate - student generates QR code for a deal
  if (method === 'POST' && subPath === 'generate') {
    const body = await request.json() as { deal_id: string }
    const { deal_id } = body

    if (!deal_id) return errorResponse('deal_id is required')

    // Verify deal exists and is active
    const { data: deal, error: dealErr } = await supabase
      .from('deals')
      .select('id, title, business_id, max_redemptions_per_user')
      .eq('id', deal_id)
      .eq('is_active', true)
      .single()

    if (dealErr || !deal) return errorResponse('Deal not found or inactive', 404)

    // Check if user has already redeemed this deal (if limit set)
    if (deal.max_redemptions_per_user) {
      const { count } = await supabase
        .from('redemptions')
        .select('id', { count: 'exact', head: true })
        .eq('deal_id', deal_id)
        .eq('student_id', userId)
        .eq('status', 'redeemed')

      if ((count ?? 0) >= deal.max_redemptions_per_user) {
        return errorResponse('Redemption limit reached for this deal', 400)
      }
    }

    const scanCode = generateScanCode()
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString() // 10 minutes

    const { data, error } = await supabase
      .from('redemptions')
      .insert({
        deal_id,
        student_id: userId,
        scan_code: scanCode,
        status: 'pending',
        expires_at: expiresAt,
      })
      .select()
      .single()

    if (error) return errorResponse(error.message)
    return jsonResponse({ ...data, scan_code: scanCode }, 201)
  }

  // POST /redemptions/scan - business scans QR code to redeem
  if (method === 'POST' && subPath === 'scan') {
    const body = await request.json() as { scan_code: string }
    const { scan_code } = body

    if (!scan_code) return errorResponse('scan_code is required')

    // Verify the scanner is a business owner
    const { data: business, error: bizErr } = await supabase
      .from('businesses')
      .select('id')
      .eq('owner_id', userId)
      .single()

    if (bizErr || !business) return errorResponse('Only businesses can scan QR codes', 403)

    // Find the redemption
    const { data: redemption, error: redErr } = await supabase
      .from('redemptions')
      .select('*, deals(business_id, title)')
      .eq('scan_code', scan_code)
      .eq('status', 'pending')
      .single()

    if (redErr || !redemption) return errorResponse('Invalid or already used QR code', 404)

    // Verify the deal belongs to this business
    if (redemption.deals?.business_id !== business.id) {
      return errorResponse('This QR code is not for your business', 403)
    }

    // Check expiry
    if (new Date(redemption.expires_at) < new Date()) {
      await supabase
        .from('redemptions')
        .update({ status: 'expired' })
        .eq('id', redemption.id)
      return errorResponse('QR code has expired', 400)
    }

    // Mark as redeemed
    const { data, error } = await supabase
      .from('redemptions')
      .update({ status: 'redeemed', redeemed_at: new Date().toISOString() })
      .eq('id', redemption.id)
      .select()
      .single()

    if (error) return errorResponse(error.message)
    return jsonResponse({ success: true, redemption: data })
  }

  // GET /redemptions/my - student gets their redemption history
  if (method === 'GET' && subPath === 'my') {
    const { data, error } = await supabase
      .from('redemptions')
      .select('*, deals(id, title, description, businesses(id, name))')
      .eq('student_id', userId)
      .order('created_at', { ascending: false })

    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  // GET /redemptions/business - business gets all redemptions for their deals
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
      .order('created_at', { ascending: false })

    if (error) return errorResponse(error.message)
    return jsonResponse(data)
  }

  return errorResponse('Route not found', 404)
}
