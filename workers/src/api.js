// Generate a URL-safe random ID
function generateId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => chars[b % chars.length]).join('');
}

// Validate Solana wallet address (base58, 32-44 chars)
function isValidSolanaAddress(address) {
  if (!address || typeof address !== 'string') return false;
  if (address.length < 32 || address.length > 44) return false;
  const base58Regex = /^[1-9A-HJ-NP-Za-km-z]+$/;
  return base58Regex.test(address);
}

export async function handleApiLinks(request, env) {
  const body = await request.json();
  const { merchant_wallet, amount, memo, redirect_url } = body;

  // Validation
  if (!merchant_wallet) {
    throw new ApiError('merchant_wallet is required', 400);
  }
  if (!isValidSolanaAddress(merchant_wallet)) {
    throw new ApiError('Invalid Solana wallet address', 400);
  }
  if (amount === undefined || amount === null) {
    throw new ApiError('amount is required', 400);
  }
  const numAmount = Number(amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    throw new ApiError('amount must be a positive number', 400);
  }
  if (numAmount > 1_000_000) {
    throw new ApiError('amount exceeds maximum (1,000,000 USDC)', 400);
  }
  if (redirect_url) {
    try {
      new URL(redirect_url);
    } catch {
      throw new ApiError('redirect_url must be a valid URL', 400);
    }
  }

  const id = generateId();
  const now = new Date().toISOString();

  const link = {
    id,
    merchant_wallet,
    amount: numAmount,
    memo: memo || null,
    redirect_url: redirect_url || null,
    status: 'pending',
    created_at: now,
    paid_at: null,
    tx_signature: null,
    payer_wallet: null,
  };

  // Store in KV with 90 day expiration
  await env.SLUICE_LINKS.put(`link:${id}`, JSON.stringify(link), {
    expirationTtl: 90 * 24 * 60 * 60,
  });

  // Determine base URL
  const requestUrl = new URL(request.url);
  const baseUrl = `${requestUrl.protocol}//${requestUrl.host}`;

  return {
    id: link.id,
    url: `${baseUrl}/pay/${link.id}`,
    merchant_wallet: link.merchant_wallet,
    amount: link.amount,
    memo: link.memo,
    status: link.status,
    created_at: link.created_at,
  };
}

export async function handleGetLink(id, env) {
  const data = await env.SLUICE_LINKS.get(`link:${id}`);
  if (!data) return null;
  return JSON.parse(data);
}

export async function handleMarkPaid(id, request, env) {
  const data = await env.SLUICE_LINKS.get(`link:${id}`);
  if (!data) return null;

  const link = JSON.parse(data);
  const body = await request.json();

  link.status = 'paid';
  link.paid_at = new Date().toISOString();
  link.tx_signature = body.tx_signature || null;
  link.payer_wallet = body.payer_wallet || null;

  await env.SLUICE_LINKS.put(`link:${id}`, JSON.stringify(link), {
    expirationTtl: 90 * 24 * 60 * 60,
  });

  return link;
}

class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
