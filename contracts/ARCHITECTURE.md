# SluicePay Smart Contract Architecture

## Overview
Permissionless recurring USDC subscriptions on Solana via Anchor program.
No KYC. No escrow. Merchant = wallet. Subscriber = wallet.

## Core Flow
```
1. Merchant → create_plan(amount, interval, merchant_wallet)
2. Subscriber → subscribe(plan) → approves token delegate + creates subscription account
3. Crank (anyone) → charge(subscription) → pulls USDC from subscriber → merchant
4. Subscriber → cancel() → revokes delegate, closes subscription
```

## On-Chain Accounts

### SubscriptionPlan (PDA: seeds = ["plan", merchant, plan_id])
```rust
pub struct SubscriptionPlan {
    pub merchant: Pubkey,           // merchant wallet
    pub merchant_token_account: Pubkey, // merchant USDC ATA
    pub amount: u64,                // charge amount (USDC lamports, 6 decimals)
    pub interval: i64,              // seconds between charges (e.g., 2592000 = 30 days)
    pub plan_id: [u8; 16],          // unique plan identifier
    pub active_subscribers: u32,    // count of active subs
    pub is_active: bool,            // merchant can deactivate
    pub created_at: i64,
    pub bump: u8,
}
```

### Subscription (PDA: seeds = ["subscription", plan, subscriber])
```rust
pub struct Subscription {
    pub plan: Pubkey,               // subscription plan
    pub subscriber: Pubkey,         // subscriber wallet
    pub subscriber_token_account: Pubkey, // subscriber USDC ATA
    pub created_at: i64,
    pub last_charged_at: i64,       // timestamp of last successful charge
    pub next_charge_at: i64,        // when next charge is due
    pub charges_completed: u32,     // total successful charges
    pub status: SubscriptionStatus, // Active | Cancelled | Lapsed
    pub bump: u8,
}

pub enum SubscriptionStatus {
    Active,
    Cancelled,
    Lapsed,  // failed charge (insufficient funds / delegate revoked)
}
```

## Instructions

### 1. create_plan
- **Signer**: merchant
- **Creates**: SubscriptionPlan PDA
- **Args**: amount (u64), interval (i64), plan_id ([u8; 16])

### 2. subscribe
- **Signer**: subscriber
- **Creates**: Subscription PDA
- **Delegate**: Approves program PDA as delegate on subscriber's USDC account
  - Delegate amount = plan.amount (refreshed each charge cycle)
- **First charge**: Immediately charges first payment on subscribe
- **Sets**: next_charge_at = now + interval

### 3. charge
- **Signer**: anyone (permissionless crank)
- **Validates**: Clock::get().unix_timestamp >= subscription.next_charge_at
- **Executes**: transfer_checked from subscriber ATA → merchant ATA via delegate
- **Updates**: last_charged_at, next_charge_at += interval, charges_completed++
- **Re-approves**: delegate for next cycle's amount
- **On failure** (insufficient funds): sets status = Lapsed

### 4. cancel
- **Signer**: subscriber OR merchant
- **Revokes**: token delegate
- **Updates**: status = Cancelled
- **Decrements**: plan.active_subscribers

### 5. update_plan
- **Signer**: merchant
- **Can update**: is_active (pause new subscriptions)
- **Cannot change**: amount, interval (would break existing subs)

### 6. close_plan
- **Signer**: merchant
- **Requires**: active_subscribers == 0
- **Closes**: PDA account, returns rent to merchant

## Token Delegate Pattern

The key mechanism: SPL Token `approve` instruction.

```
subscriber's USDC ATA → delegate authority: program PDA
delegate amount: plan.amount per charge cycle
```

When `charge` fires:
1. Program PDA signs as delegate
2. Calls `transfer_checked` from subscriber → merchant
3. Re-approves delegate for next cycle

Subscriber can revoke delegate anytime via standard SPL token `revoke` = instant cancel outside the program too.

## Crank Design

The `charge` instruction is **permissionless** — anyone can call it.
This enables:
- SluicePay hosted crank (our Cloudflare Worker on a schedule)
- Merchant running their own crank
- Third-party crank networks (Clockwork, etc.)
- MEV searchers (charge earns no fee currently, but could add tip)

### Grace Period
- If charge is late (crank missed the window), it still works as long as:
  - Subscriber has funds
  - Delegate is still approved
  - Status is Active
- No "double charge" risk — next_charge_at advances by exactly one interval

## Security Considerations

1. **No escrow** — funds stay in subscriber's wallet until charged
2. **Delegate limited** — only approved for one charge amount at a time
3. **Subscriber sovereignty** — can revoke delegate at any time (even outside program)
4. **Charge validation** — program checks timestamp, won't charge early
5. **PDA authority** — only the program can use the delegate, no admin keys

## USDC Mint Addresses
- **Mainnet**: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
- **Devnet**: 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU (or use spl-token create-mint)

## API Integration (Cloudflare Worker)

The existing sluice-api worker extends to support subscriptions:

```
POST /api/plans          → create_plan (signs tx, returns for merchant to sign)
GET  /api/plans/:id      → get plan details
POST /api/subscribe/:id  → subscribe (builds tx for subscriber wallet to sign)
GET  /api/subscriptions  → list subscriptions (by merchant or subscriber)
POST /api/charge/:id     → trigger charge (crank endpoint)
POST /api/cancel/:id     → cancel subscription
```

## Development Plan
1. Scaffold Anchor project
2. Implement create_plan + subscribe + charge + cancel
3. Write tests (anchor test on localnet)
4. Deploy to devnet
5. Build crank worker
6. Integrate with sluice-api
7. Mainnet deploy
