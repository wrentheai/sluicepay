import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { SluiceSubscriptions } from "../target/types/sluice_subscriptions";
import {
  createMint,
  createAccount,
  mintTo,
  getAccount,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { assert } from "chai";
import { PublicKey, Keypair, SystemProgram } from "@solana/web3.js";
import BN from "bn.js";

describe("sluice-subscriptions", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace
    .SluiceSubscriptions as Program<SluiceSubscriptions>;

  // Test wallets
  const merchant = Keypair.generate();
  const subscriber = Keypair.generate();
  const cranker = Keypair.generate();

  // Token accounts
  let mint: PublicKey;
  let merchantTokenAccount: PublicKey;
  let subscriberTokenAccount: PublicKey;

  // Plan params
  const planId = new Uint8Array(16);
  planId[0] = 1;
  const planAmount = new BN(1_000_000); // 1 USDC (6 decimals)
  const planInterval = new BN(5); // 5 seconds for testing (faster)

  // PDAs
  let planPda: PublicKey;
  let planBump: number;
  let subscriptionPda: PublicKey;
  let subscriptionBump: number;
  let delegateAuthorityPda: PublicKey;
  let delegateAuthorityBump: number;

  before(async () => {
    const airdropMerchant = await provider.connection.requestAirdrop(
      merchant.publicKey,
      10 * anchor.web3.LAMPORTS_PER_SOL
    );
    await provider.connection.confirmTransaction(airdropMerchant);

    const airdropSubscriber = await provider.connection.requestAirdrop(
      subscriber.publicKey,
      10 * anchor.web3.LAMPORTS_PER_SOL
    );
    await provider.connection.confirmTransaction(airdropSubscriber);

    const airdropCranker = await provider.connection.requestAirdrop(
      cranker.publicKey,
      2 * anchor.web3.LAMPORTS_PER_SOL
    );
    await provider.connection.confirmTransaction(airdropCranker);

    mint = await createMint(
      provider.connection,
      (provider.wallet as anchor.Wallet).payer,
      (provider.wallet as anchor.Wallet).payer.publicKey,
      null,
      6
    );

    merchantTokenAccount = await createAccount(
      provider.connection,
      (provider.wallet as anchor.Wallet).payer,
      mint,
      merchant.publicKey
    );

    subscriberTokenAccount = await createAccount(
      provider.connection,
      (provider.wallet as anchor.Wallet).payer,
      mint,
      subscriber.publicKey
    );

    await mintTo(
      provider.connection,
      (provider.wallet as anchor.Wallet).payer,
      mint,
      subscriberTokenAccount,
      (provider.wallet as anchor.Wallet).payer,
      100_000_000 // 100 USDC
    );

    [planPda, planBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("plan"), merchant.publicKey.toBuffer(), Buffer.from(planId)],
      program.programId
    );

    [subscriptionPda, subscriptionBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("subscription"), planPda.toBuffer(), subscriber.publicKey.toBuffer()],
      program.programId
    );

    [delegateAuthorityPda, delegateAuthorityBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("delegate")],
      program.programId
    );
  });

  it("creates a subscription plan", async () => {
    const tx = await program.methods
      .createPlan(planAmount, planInterval, Array.from(planId) as any)
      .accounts({
        merchant: merchant.publicKey,
        merchantTokenAccount,
        plan: planPda,
        mint,
        systemProgram: SystemProgram.programId,
      })
      .signers([merchant])
      .rpc();

    const plan = await program.account.subscriptionPlan.fetch(planPda);
    assert.ok(plan.merchant.equals(merchant.publicKey));
    assert.equal(plan.amount.toNumber(), 1_000_000);
    assert.equal(plan.interval.toNumber(), 5);
    assert.equal(plan.activeSubscribers, 0);
    assert.equal(plan.isActive, true);
    console.log("  ✓ Plan created:", tx.slice(0, 20) + "...");
  });

  it("subscribes and charges immediately", async () => {
    const subBefore = await getAccount(provider.connection, subscriberTokenAccount);
    const merchBefore = await getAccount(provider.connection, merchantTokenAccount);

    await program.methods
      .subscribe()
      .accounts({
        subscriber: subscriber.publicKey,
        plan: planPda,
        subscription: subscriptionPda,
        subscriberTokenAccount,
        merchantTokenAccount,
        delegateAuthority: delegateAuthorityPda,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([subscriber])
      .rpc();

    const sub = await program.account.subscription.fetch(subscriptionPda);
    assert.equal(sub.chargesCompleted, 1);
    assert.deepEqual(sub.status, { active: {} });

    const subAfter = await getAccount(provider.connection, subscriberTokenAccount);
    const merchAfter = await getAccount(provider.connection, merchantTokenAccount);
    assert.equal(Number(subBefore.amount) - Number(subAfter.amount), 1_000_000);
    assert.equal(Number(merchAfter.amount) - Number(merchBefore.amount), 1_000_000);

    const plan = await program.account.subscriptionPlan.fetch(planPda);
    assert.equal(plan.activeSubscribers, 1);
    console.log("  ✓ Subscribed + first charge deducted");
  });

  it("rejects early charge", async () => {
    try {
      await program.methods
        .charge()
        .accounts({
          cranker: cranker.publicKey,
          plan: planPda,
          subscription: subscriptionPda,
          subscriberTokenAccount,
          merchantTokenAccount,
          delegateAuthority: delegateAuthorityPda,
          mint,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([cranker])
        .rpc();
      assert.fail("Should have thrown");
    } catch (err: any) {
      assert.include(err.toString(), "ChargeTooEarly");
      console.log("  ✓ Early charge rejected");
    }
  });

  it("charges after interval", async () => {
    console.log("  Waiting 6s for interval...");
    await new Promise((r) => setTimeout(r, 6_000));

    const subBefore = await getAccount(provider.connection, subscriberTokenAccount);

    await program.methods
      .charge()
      .accounts({
        cranker: cranker.publicKey,
        plan: planPda,
        subscription: subscriptionPda,
        subscriberTokenAccount,
        merchantTokenAccount,
        delegateAuthority: delegateAuthorityPda,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([cranker])
      .rpc();

    const subAfter = await getAccount(provider.connection, subscriberTokenAccount);
    assert.equal(Number(subBefore.amount) - Number(subAfter.amount), 1_000_000);

    const sub = await program.account.subscription.fetch(subscriptionPda);
    assert.equal(sub.chargesCompleted, 2);
    console.log("  ✓ Crank charge successful");
  });

  it("cancels subscription", async () => {
    await program.methods
      .cancel()
      .accounts({
        signer: subscriber.publicKey,
        plan: planPda,
        subscription: subscriptionPda,
        subscriberTokenAccount,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([subscriber])
      .rpc();

    const sub = await program.account.subscription.fetch(subscriptionPda);
    assert.deepEqual(sub.status, { cancelled: {} });

    const plan = await program.account.subscriptionPlan.fetch(planPda);
    assert.equal(plan.activeSubscribers, 0);
    console.log("  ✓ Cancelled + delegate revoked");
  });

  it("rejects charge on cancelled sub", async () => {
    try {
      await program.methods
        .charge()
        .accounts({
          cranker: cranker.publicKey,
          plan: planPda,
          subscription: subscriptionPda,
          subscriberTokenAccount,
          merchantTokenAccount,
          delegateAuthority: delegateAuthorityPda,
          mint,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([cranker])
        .rpc();
      assert.fail("Should have thrown");
    } catch (err: any) {
      assert.include(err.toString(), "SubscriptionNotActive");
      console.log("  ✓ Cancelled sub charge rejected");
    }
  });
});
