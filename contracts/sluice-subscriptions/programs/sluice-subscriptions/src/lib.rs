use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Mint};

declare_id!("11111111111111111111111111111111"); // placeholder, updated after first build

#[program]
pub mod sluice_subscriptions {
    use super::*;

    /// Merchant creates a subscription plan
    pub fn create_plan(
        ctx: Context<CreatePlan>,
        amount: u64,
        interval: i64,
        plan_id: [u8; 16],
    ) -> Result<()> {
        require!(amount > 0, SluiceError::InvalidAmount);
        require!(interval > 0, SluiceError::InvalidInterval);

        let plan = &mut ctx.accounts.plan;
        plan.merchant = ctx.accounts.merchant.key();
        plan.merchant_token_account = ctx.accounts.merchant_token_account.key();
        plan.amount = amount;
        plan.interval = interval;
        plan.plan_id = plan_id;
        plan.active_subscribers = 0;
        plan.is_active = true;
        plan.created_at = Clock::get()?.unix_timestamp;
        plan.bump = ctx.bumps.plan;

        msg!(
            "Plan created: merchant={}, amount={}, interval={}s",
            plan.merchant,
            plan.amount,
            plan.interval
        );

        Ok(())
    }

    /// Subscriber joins a plan. First charge fires immediately.
    pub fn subscribe(ctx: Context<Subscribe>) -> Result<()> {
        let plan = &ctx.accounts.plan;
        require!(plan.is_active, SluiceError::PlanInactive);

        let now = Clock::get()?.unix_timestamp;

        // Initialize subscription
        let subscription = &mut ctx.accounts.subscription;
        subscription.plan = ctx.accounts.plan.key();
        subscription.subscriber = ctx.accounts.subscriber.key();
        subscription.subscriber_token_account = ctx.accounts.subscriber_token_account.key();
        subscription.created_at = now;
        subscription.last_charged_at = now;
        subscription.next_charge_at = now + plan.interval;
        subscription.charges_completed = 1; // first charge happens now
        subscription.status = SubscriptionStatus::Active;
        subscription.bump = ctx.bumps.subscription;

        // First charge: direct transfer from subscriber (they are signer)
        let transfer_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            token::TransferChecked {
                from: ctx.accounts.subscriber_token_account.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.merchant_token_account.to_account_info(),
                authority: ctx.accounts.subscriber.to_account_info(),
            },
        );
        token::transfer_checked(transfer_ctx, plan.amount, ctx.accounts.mint.decimals)?;

        // Approve program PDA as delegate for future charges.
        // Delegate amount is u64::MAX — the program enforces timing and amount on-chain.
        // Subscriber can revoke anytime to cancel.
        let approve_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            token::Approve {
                to: ctx.accounts.subscriber_token_account.to_account_info(),
                delegate: ctx.accounts.delegate_authority.to_account_info(),
                authority: ctx.accounts.subscriber.to_account_info(),
            },
        );
        token::approve(approve_ctx, u64::MAX)?;

        // Increment active subscribers
        let plan = &mut ctx.accounts.plan;
        plan.active_subscribers = plan.active_subscribers.checked_add(1).unwrap();

        msg!(
            "Subscribed: subscriber={}, plan={}, first charge={}",
            subscription.subscriber,
            subscription.plan,
            plan.amount
        );

        Ok(())
    }

    /// Permissionless crank: pulls USDC from subscriber to merchant
    pub fn charge(ctx: Context<Charge>) -> Result<()> {
        let subscription = &ctx.accounts.subscription;
        let plan = &ctx.accounts.plan;

        require!(
            subscription.status == SubscriptionStatus::Active,
            SluiceError::SubscriptionNotActive
        );

        let now = Clock::get()?.unix_timestamp;
        require!(
            now >= subscription.next_charge_at,
            SluiceError::ChargeTooEarly
        );

        // Build PDA signer seeds
        let seeds: &[&[u8]] = &[b"delegate", &[ctx.accounts.delegate_authority.bump]];
        let signer_seeds = &[seeds];

        // Transfer via delegate authority
        let transfer_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            token::TransferChecked {
                from: ctx.accounts.subscriber_token_account.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.merchant_token_account.to_account_info(),
                authority: ctx.accounts.delegate_authority.to_account_info(),
            },
            signer_seeds,
        );
        token::transfer_checked(transfer_ctx, plan.amount, ctx.accounts.mint.decimals)?;

        // Update subscription state
        let subscription = &mut ctx.accounts.subscription;
        subscription.last_charged_at = now;
        subscription.next_charge_at = now + plan.interval;
        subscription.charges_completed = subscription.charges_completed.checked_add(1).unwrap();

        msg!(
            "Charged: subscription={}, amount={}, next_charge_at={}",
            subscription.key(),
            plan.amount,
            subscription.next_charge_at
        );

        Ok(())
    }

    /// Cancel subscription - callable by subscriber or merchant
    pub fn cancel(ctx: Context<Cancel>) -> Result<()> {
        let subscription = &mut ctx.accounts.subscription;
        require!(
            subscription.status == SubscriptionStatus::Active,
            SluiceError::SubscriptionNotActive
        );

        subscription.status = SubscriptionStatus::Cancelled;

        // Decrement active subscribers
        let plan = &mut ctx.accounts.plan;
        plan.active_subscribers = plan.active_subscribers.checked_sub(1).unwrap();

        // Revoke delegate - only if subscriber is the signer (they own the token account)
        if ctx.accounts.signer.key() == subscription.subscriber {
            let revoke_ctx = CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                token::Revoke {
                    source: ctx.accounts.subscriber_token_account.to_account_info(),
                    authority: ctx.accounts.signer.to_account_info(),
                },
            );
            token::revoke(revoke_ctx)?;
        }

        msg!(
            "Cancelled: subscription={}, by={}",
            subscription.key(),
            ctx.accounts.signer.key()
        );

        Ok(())
    }
}

// ============================================================
// Delegate Authority PDA - used as token delegate
// ============================================================

#[account]
pub struct DelegateAuthority {
    pub bump: u8,
}

impl DelegateAuthority {
    pub const SIZE: usize = 8 + 1; // discriminator + bump
}

// ============================================================
// State Accounts
// ============================================================

#[account]
pub struct SubscriptionPlan {
    pub merchant: Pubkey,
    pub merchant_token_account: Pubkey,
    pub amount: u64,
    pub interval: i64,
    pub plan_id: [u8; 16],
    pub active_subscribers: u32,
    pub is_active: bool,
    pub created_at: i64,
    pub bump: u8,
}

impl SubscriptionPlan {
    pub const SIZE: usize = 8  // discriminator
        + 32  // merchant
        + 32  // merchant_token_account
        + 8   // amount
        + 8   // interval
        + 16  // plan_id
        + 4   // active_subscribers
        + 1   // is_active
        + 8   // created_at
        + 1;  // bump
}

#[account]
pub struct Subscription {
    pub plan: Pubkey,
    pub subscriber: Pubkey,
    pub subscriber_token_account: Pubkey,
    pub created_at: i64,
    pub last_charged_at: i64,
    pub next_charge_at: i64,
    pub charges_completed: u32,
    pub status: SubscriptionStatus,
    pub bump: u8,
}

impl Subscription {
    pub const SIZE: usize = 8  // discriminator
        + 32  // plan
        + 32  // subscriber
        + 32  // subscriber_token_account
        + 8   // created_at
        + 8   // last_charged_at
        + 8   // next_charge_at
        + 4   // charges_completed
        + 1   // status (enum, 1 byte)
        + 1;  // bump
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum SubscriptionStatus {
    Active,
    Cancelled,
    Lapsed,
}

// ============================================================
// Instruction Contexts
// ============================================================

#[derive(Accounts)]
#[instruction(amount: u64, interval: i64, plan_id: [u8; 16])]
pub struct CreatePlan<'info> {
    #[account(mut)]
    pub merchant: Signer<'info>,

    #[account(
        token::mint = mint,
        token::authority = merchant,
    )]
    pub merchant_token_account: Account<'info, TokenAccount>,

    #[account(
        init,
        payer = merchant,
        space = SubscriptionPlan::SIZE,
        seeds = [b"plan", merchant.key().as_ref(), &plan_id],
        bump,
    )]
    pub plan: Account<'info, SubscriptionPlan>,

    pub mint: Account<'info, Mint>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Subscribe<'info> {
    #[account(mut)]
    pub subscriber: Signer<'info>,

    #[account(
        mut,
        has_one = merchant_token_account,
    )]
    pub plan: Account<'info, SubscriptionPlan>,

    #[account(
        init,
        payer = subscriber,
        space = Subscription::SIZE,
        seeds = [b"subscription", plan.key().as_ref(), subscriber.key().as_ref()],
        bump,
    )]
    pub subscription: Account<'info, Subscription>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = subscriber,
    )]
    pub subscriber_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = mint,
    )]
    pub merchant_token_account: Account<'info, TokenAccount>,

    /// The PDA that will act as token delegate
    /// CHECK: This is a PDA used as delegate authority, validated by seeds
    #[account(
        seeds = [b"delegate"],
        bump,
    )]
    pub delegate_authority: Account<'info, DelegateAuthority>,

    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Charge<'info> {
    /// Anyone can crank
    pub cranker: Signer<'info>,

    #[account(
        has_one = merchant_token_account,
    )]
    pub plan: Account<'info, SubscriptionPlan>,

    #[account(
        mut,
        has_one = plan,
        has_one = subscriber_token_account,
    )]
    pub subscription: Account<'info, Subscription>,

    #[account(
        mut,
        token::mint = mint,
    )]
    pub subscriber_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = mint,
    )]
    pub merchant_token_account: Account<'info, TokenAccount>,

    #[account(
        seeds = [b"delegate"],
        bump = delegate_authority.bump,
    )]
    pub delegate_authority: Account<'info, DelegateAuthority>,

    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct Cancel<'info> {
    #[account(
        constraint = signer.key() == subscription.subscriber || signer.key() == plan.merchant @ SluiceError::Unauthorized
    )]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub plan: Account<'info, SubscriptionPlan>,

    #[account(
        mut,
        has_one = plan,
    )]
    pub subscription: Account<'info, Subscription>,

    #[account(
        mut,
        token::mint = mint,
    )]
    pub subscriber_token_account: Account<'info, TokenAccount>,

    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

// ============================================================
// Errors
// ============================================================

#[error_code]
pub enum SluiceError {
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Interval must be greater than zero")]
    InvalidInterval,
    #[msg("Subscription plan is not active")]
    PlanInactive,
    #[msg("Subscription is not active")]
    SubscriptionNotActive,
    #[msg("Charge attempted too early")]
    ChargeTooEarly,
    #[msg("Unauthorized: caller is not subscriber or merchant")]
    Unauthorized,
}
