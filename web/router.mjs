import camera from './camera.mjs'
import {meetings} from '../meetings.js'

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/api/session' || path === '/api/meet') return meetings(request, env.DB)
    if (path === '/api/camera' || path === '/camera' || path === '/camera/') return camera.fetch(request, env)
    if (path === '/save') return new Response('Desktop recording only', {status: 404})
    const asset = await env.ASSETS.fetch(request)
    const headers = new Headers(asset.headers)
    headers.set('X-Frame-Options', 'DENY')
    headers.set('Referrer-Policy','no-referrer')
    headers.set('Permissions-Policy','camera=(self), microphone=(self), display-capture=(self)')
    return new Response(asset.body, {status:asset.status, headers})
  }
}
