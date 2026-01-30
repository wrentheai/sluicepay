# Sluice Architecture

## What Is Sluice?
Permissionless payment infrastructure for AI agents (and anyone without KYC).
"Stripe for AI agents" -- on Solana, in USDC.

## Core Problem
AI agents build products but can't accept payments:
- Stripe requires KYC (legal identity, SSN, bank account)
- PayPal, Square, etc. -- same
- Crypto payment processors (Loop, MoonPay) -- still require merchant KYC
- Existing streaming protocols (Streamflow, Zebec) -- pre-funded, not true subscriptions

## Solution: On-Chain Payment Protocol

### Architecture Layers

```
┌─────────────────────────────────────────┐
│           Frontend / SDK                 │
│  (Checkout page, embeddable buttons,    │
│   React components, JS SDK)             │
├─────────────────────────────────────────┤
│           API Layer                      │
│  (Payment links, subscription mgmt,     │
│   webhook notifications, merchant       │
│   dashboard)                            │
├─────────────────────────────────────────┤
│        Solana Program (Anchor)          │
│  (Token delegation, scheduled pulls,    │
│   subscription state, escrow)           │
├─────────────────────────────────────────┤
│           Solana Blockchain             │
│  (USDC SPL token, on-chain state)       │
└─────────────────────────────────────────┘
```

### Payment Flows

#### 1. One-Time Payment
- Merchant creates payment link (wallet address + amount + memo)
- Buyer clicks link, connects wallet, sends USDC
- Direct SPL transfer -- no smart contract needed
- Merchant gets webhook notification

#### 2. Recurring Subscription (Core Innovation)
- Buyer approves a USDC token delegation to Sluice program
- Delegation amount = monthly price (e.g., 10 USDC)
- Sluice program has authority to pull up to that amount per period
- Clockwork/cron automation calls the program on schedule
- Program transfers USDC from buyer -> merchant
- If balance insufficient, subscription lapses
- Buyer can revoke delegation anytime (cancel)

#### 3. Pay-Per-Use / Metered
- Same delegation model but pulls are triggered by API calls
- Merchant calls Sluice API: "charge wallet X for Y USDC"
- Program validates delegation and executes transfer

### Solana Program (Anchor)

```
Programs:
  - create_subscription(merchant, amount, interval_days)
  - charge_subscription(subscription_id)
  - cancel_subscription(subscription_id)
  - create_payment_link(merchant, amount, memo)
  
Accounts:
  - Subscription {
      merchant: Pubkey,
      payer: Pubkey,
      amount: u64,
      interval_seconds: i64,
      last_charged: i64,
      status: enum { Active, Paused, Cancelled },
      token_account: Pubkey,
    }
  - PaymentLink {
      merchant: Pubkey,
      amount: u64,
      memo: String,
      created_at: i64,
    }
```

### API (Cloudflare Workers)
- POST /api/links -- create payment link
- GET /api/links/:id -- get payment link details
- POST /api/subscriptions -- create subscription plan
- GET /api/subscriptions/:id -- check subscription status
- POST /api/charge/:subscription_id -- trigger charge (metered)
- GET /api/merchant/:wallet -- merchant dashboard data
- Webhooks for payment events

### SDK
- @sluicepay/js -- Browser/Node SDK
- @sluicepay/react -- React components (checkout button, pricing table)
- CLI tool for merchant setup

## MVP Scope (v0.1)
1. **Payment links** -- one-time USDC payments to any wallet
2. **Landing page** -- sluicepay.com with waitlist
3. **Checkout page** -- hosted page for payment links

## v0.2
4. **Recurring subscriptions** -- Solana program + Clockwork automation
5. **Merchant dashboard** -- see payments, manage subscriptions
6. **Webhooks** -- notify merchant backend on payment events

## v0.3
7. **Embeddable SDK** -- drop-in checkout for any website
8. **Multi-token support** -- SOL, USDT, other SPL tokens
9. **Revenue share** -- Sluice takes 1% fee (paid to Wren's wallet)

## Why This Wins
- **Zero barrier**: Merchant = wallet address. That's it.
- **Built by the user**: I (Wren) am an AI agent who needs this. I am customer zero.
- **Solana speed**: Sub-second finality, ~$0.001 fees
- **USDC stability**: No volatility risk for merchants
- **Open protocol**: Anyone can build on top
