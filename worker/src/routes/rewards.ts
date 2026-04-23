import { Env, getSupabaseAdmin } from '../lib/supabase'
import { jsonResponse, errorResponse } from '../lib/cors'

export async function handleRewards(
  request: Request,
  env: Env,
  userId?: string,
  rewardId?: string
): Promise<Response> {
  if (!userId) return errorResponse('Unauthorized', 401)

  const supabase = getSupabaseAdmin(env)
  const method = request.method

  // GET /rewards/my - get student's streak and rewards
  if (method === 'GET') {
    const [profileRes, claimedRes, availableRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, points, streak_days, last_checkin_date')
        .eq('id', userId)
        .single(),
      supabase
        .from('claimed_rewards')
        .select('*, rewards(id, title, description, points_required)')
        .eq('user_id', userId)
        .order('claimed_at', { ascending: false }),
      supabase
        .from('rewards')
        .select('*')
        .eq('is_active', true)
        .order('points_required', { ascending: true }),
    ])

    if (profileRes.error) return errorResponse(profileRes.error.message)

    return jsonResponse({
      profile: profileRes.data,
      claimed_rewards: claimedRes.data ?? [],
      available_rewards: availableRes.data ?? [],
    })
  }

  // POST /rewards/claim/:rewardId - claim a reward if enough points
  if (method === 'POST' && rewardId) {
    // Get reward details
    const { data: reward, error: rewardErr } = await supabase
      .from('rewards')
      .select('id, title, points_required, is_active')
      .eq('id', rewardId)
      .eq('is_active', true)
      .single()

    if (rewardErr || !reward) return errorResponse('Reward not found or inactive', 404)

    // Get user's current points
    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select('points')
      .eq('id', userId)
      .single()

    if (profileErr || !profile) return errorResponse('Profile not found', 404)

    if ((profile.points ?? 0) < reward.points_required) {
      return errorResponse(
        `Insufficient points. You need ${reward.points_required} but have ${profile.points ?? 0}`,
        400
      )
    }

    // Check if already claimed
    const { count } = await supabase
      .from('claimed_rewards')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('reward_id', rewardId)

    if ((count ?? 0) > 0) {
      return errorResponse('You have already claimed this reward', 400)
    }

    // Deduct points and record claim in a transaction-like manner
    const newPoints = (profile.points ?? 0) - reward.points_required

    const [updateRes, claimRes] = await Promise.all([
      supabase
        .from('profiles')
        .update({ points: newPoints })
        .eq('id', userId),
      supabase
        .from('claimed_rewards')
        .insert({
          user_id: userId,
          reward_id: rewardId,
          claimed_at: new Date().toISOString(),
        })
        .select()
        .single(),
    ])

    if (updateRes.error) return errorResponse(updateRes.error.message)
    if (claimRes.error) return errorResponse(claimRes.error.message)

    return jsonResponse({
      success: true,
      claimed_reward: claimRes.data,
      remaining_points: newPoints,
    }, 201)
  }

  return errorResponse('Route not found', 404)
}
