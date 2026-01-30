import { handleApiLinks, handleGetLink, handleMarkPaid } from './api.js';
import { renderCheckoutPage } from './checkout.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    try {
      // POST /api/links - Create payment link
      if (method === 'POST' && path === '/api/links') {
        const result = await handleApiLinks(request, env);
        return jsonResponse(result, 201, corsHeaders);
      }

      // GET /api/links/:id - Get payment link details
      const apiLinkMatch = path.match(/^\/api\/links\/([a-zA-Z0-9_-]+)$/);
      if (method === 'GET' && apiLinkMatch) {
        const id = apiLinkMatch[1];
        const result = await handleGetLink(id, env);
        if (!result) {
          return jsonResponse({ error: 'Payment link not found' }, 404, corsHeaders);
        }
        return jsonResponse(result, 200, corsHeaders);
      }

      // POST /api/links/:id/paid - Mark link as paid (called by checkout page)
      const paidMatch = path.match(/^\/api\/links\/([a-zA-Z0-9_-]+)\/paid$/);
      if (method === 'POST' && paidMatch) {
        const id = paidMatch[1];
        const result = await handleMarkPaid(id, request, env);
        if (!result) {
          return jsonResponse({ error: 'Payment link not found' }, 404, corsHeaders);
        }
        return jsonResponse(result, 200, corsHeaders);
      }

      // GET /pay/:id - Hosted checkout page
      const payMatch = path.match(/^\/pay\/([a-zA-Z0-9_-]+)$/);
      if (method === 'GET' && payMatch) {
        const id = payMatch[1];
        const link = await handleGetLink(id, env);
        if (!link) {
          return new Response('Payment link not found', {
            status: 404,
            headers: { 'Content-Type': 'text/html' },
          });
        }
        const html = renderCheckoutPage(link);
        return new Response(html, {
          status: 200,
          headers: { 'Content-Type': 'text/html;charset=UTF-8' },
        });
      }

      // Health check
      if (path === '/' || path === '/health') {
        return jsonResponse({
          name: 'Sluice API',
          version: '0.1.0',
          status: 'ok',
        }, 200, corsHeaders);
      }

      return jsonResponse({ error: 'Not found' }, 404, corsHeaders);
    } catch (err) {
      console.error('Worker error:', err);
      const status = err.status || 500;
      const message = status < 500 ? err.message : 'Internal server error';
      return jsonResponse({ error: message }, status, corsHeaders);
    }
  },
};

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}
