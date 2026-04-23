import { corsHeaders, corsResponse, errorResponse } from './lib/cors'
import { requireAuth, isAuthResult } from './lib/auth'
import { handleDeals } from './routes/deals'
import { handleRedemptions } from './routes/redemptions'
import { handleCheckins } from './routes/checkins'
import { handleHeatmap } from './routes/heatmap'
import { handlePosts } from './routes/posts'
import { handleRewards } from './routes/rewards'
import { handleBusinesses } from './routes/businesses'

interface Env {
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders })
    }

    try {
      const url = new URL(request.url)
      const pathname = url.pathname.replace(/\/$/, '') // strip trailing slash
      const segments = pathname.split('/').filter(Boolean)
      // segments[0] is the first path segment (e.g. "deals", "posts", etc.)

      // Routes that require authentication
      const protectedPrefixes = [
        'deals',
        'redemptions',
        'checkins',
        'posts',
        'rewards',
        'businesses',
        'heatmap',
      ]

      // Determine if this route needs auth
      const firstSegment = segments[0] ?? ''
      const needsAuth = protectedPrefixes.includes(firstSegment)

      let userId: string | undefined

      // Auth is required for mutations; GET on some routes is public
      const isPublicGet =
        request.method === 'GET' &&
        (firstSegment === 'deals' ||
          firstSegment === 'businesses' ||
          firstSegment === 'posts' ||
          firstSegment === 'heatmap')

      if (needsAuth && !isPublicGet) {
        const authResult = await requireAuth(request, env)
        if (!isAuthResult(authResult)) return authResult
        userId = authResult.userId
      } else if (needsAuth && isPublicGet) {
        // Try to get user if token present, but don't require it
        const authHeader = request.headers.get('Authorization')
        if (authHeader?.startsWith('Bearer ')) {
          const authResult = await requireAuth(request, env)
          if (isAuthResult(authResult)) userId = authResult.userId
        }
      }

      // --- Route matching ---

      // /deals, /deals/:id
      if (firstSegment === 'deals') {
        const dealId = segments[1]
        return handleDeals(request, env, userId, dealId)
      }

      // /redemptions/generate, /redemptions/scan, /redemptions/my, /redemptions/business
      if (firstSegment === 'redemptions') {
        const subPath = segments[1]
        return handleRedemptions(request, env, userId, subPath)
      }

      // /checkins, /checkins/my
      if (firstSegment === 'checkins') {
        const subPath = segments[1]
        return handleCheckins(request, env, userId, subPath)
      }

      // /heatmap
      if (firstSegment === 'heatmap') {
        return handleHeatmap(request, env, userId)
      }

      // /posts, /posts/:id
      if (firstSegment === 'posts') {
        const postId = segments[1]
        return handlePosts(request, env, userId, postId)
      }

      // /rewards/my, /rewards/claim/:rewardId
      if (firstSegment === 'rewards') {
        // subPath is either "my" or "claim"
        const subPath = segments[1]
        const rewardId = subPath === 'claim' ? segments[2] : undefined
        return handleRewards(request, env, userId, rewardId)
      }

      // /businesses, /businesses/profile, /businesses/:id
      if (firstSegment === 'businesses') {
        const subPath = segments[1] // undefined | "profile" | "<uuid>"
        return handleBusinesses(request, env, userId, subPath)
      }

      // Health check
      if (pathname === '/health' || pathname === '') {
        return corsResponse(JSON.stringify({ status: 'ok' }), {
          headers: { 'Content-Type': 'application/json' },
        })
      }

      return errorResponse('Not found', 404)
    } catch (err) {
      console.error('Unhandled error:', err)
      return errorResponse('Internal server error', 500)
    }
  },
}
