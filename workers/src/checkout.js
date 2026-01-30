export function renderCheckoutPage(link) {
  const { id, merchant_wallet, amount, memo, status, redirect_url } = link;
  const displayAmount = Number(amount).toFixed(2);
  const shortWallet = merchant_wallet.slice(0, 6) + '...' + merchant_wallet.slice(-4);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Pay ${displayAmount} USDC — Sluice</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #0a0a0f;
      color: #e4e4e7;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    .card {
      background: #16161d;
      border: 1px solid #27272f;
      border-radius: 16px;
      padding: 40px;
      max-width: 420px;
      width: 100%;
      box-shadow: 0 8px 32px rgba(0,0,0,0.4);
    }

    .logo {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 32px;
    }

    .logo-icon {
      width: 32px;
      height: 32px;
      background: linear-gradient(135deg, #00d4aa, #0088ff);
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: bold;
      font-size: 18px;
      color: #0a0a0f;
    }

    .logo-text {
      font-size: 20px;
      font-weight: 700;
      background: linear-gradient(135deg, #00d4aa, #0088ff);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }

    .amount-section {
      text-align: center;
      margin-bottom: 32px;
    }

    .amount-label {
      font-size: 14px;
      color: #71717a;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-bottom: 8px;
    }

    .amount {
      font-size: 48px;
      font-weight: 700;
      color: #ffffff;
      line-height: 1.1;
    }

    .currency {
      font-size: 18px;
      color: #71717a;
      font-weight: 500;
      margin-top: 4px;
    }

    .details {
      background: #1e1e26;
      border-radius: 12px;
      padding: 16px;
      margin-bottom: 24px;
    }

    .detail-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 0;
    }

    .detail-row + .detail-row {
      border-top: 1px solid #27272f;
    }

    .detail-label {
      font-size: 13px;
      color: #71717a;
    }

    .detail-value {
      font-size: 13px;
      color: #e4e4e7;
      font-family: 'SF Mono', 'Fira Code', monospace;
      cursor: pointer;
    }

    .detail-value:hover {
      color: #00d4aa;
    }

    .memo-value {
      cursor: default;
      font-family: inherit;
    }

    .memo-value:hover {
      color: #e4e4e7;
    }

    .pay-btn {
      width: 100%;
      padding: 16px;
      border: none;
      border-radius: 12px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      background: linear-gradient(135deg, #00d4aa, #0088ff);
      color: #0a0a0f;
    }

    .pay-btn:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 4px 16px rgba(0, 212, 170, 0.3);
    }

    .pay-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .status-msg {
      text-align: center;
      margin-top: 16px;
      font-size: 14px;
      min-height: 20px;
    }

    .status-msg.error { color: #ef4444; }
    .status-msg.success { color: #00d4aa; }
    .status-msg.pending { color: #f59e0b; }

    .already-paid {
      text-align: center;
      padding: 24px;
    }

    .already-paid .checkmark {
      font-size: 48px;
      margin-bottom: 12px;
    }

    .already-paid h2 {
      color: #00d4aa;
      margin-bottom: 8px;
    }

    .tx-link {
      color: #0088ff;
      text-decoration: none;
      font-size: 13px;
      font-family: monospace;
    }

    .tx-link:hover {
      text-decoration: underline;
    }

    .powered-by {
      margin-top: 24px;
      text-align: center;
      font-size: 12px;
      color: #52525b;
    }

    .powered-by a {
      color: #71717a;
      text-decoration: none;
    }

    .powered-by a:hover {
      color: #00d4aa;
    }

    .wallet-options {
      display: none;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 16px;
    }

    .wallet-options.visible {
      display: flex;
    }

    .wallet-option {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: #1e1e26;
      border: 1px solid #27272f;
      border-radius: 10px;
      cursor: pointer;
      transition: all 0.15s;
      font-size: 14px;
      color: #e4e4e7;
    }

    .wallet-option:hover {
      border-color: #00d4aa;
      background: #1e1e2a;
    }

    .wallet-option img {
      width: 28px;
      height: 28px;
      border-radius: 6px;
    }

    .spinner {
      display: inline-block;
      width: 16px;
      height: 16px;
      border: 2px solid #0a0a0f;
      border-top-color: transparent;
      border-radius: 50%;
      animation: spin 0.6s linear infinite;
      vertical-align: middle;
      margin-right: 8px;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    @media (max-width: 480px) {
      .card { padding: 28px 20px; }
      .amount { font-size: 40px; }
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">
      <div class="logo-icon">S</div>
      <div class="logo-text">Sluice</div>
    </div>

    ${status === 'paid' ? `
    <div class="already-paid">
      <div class="checkmark">✅</div>
      <h2>Payment Complete</h2>
      <p style="color: #71717a; margin-bottom: 12px;">$${displayAmount} USDC was paid successfully.</p>
      ${link.tx_signature ? `<a class="tx-link" href="https://solscan.io/tx/${link.tx_signature}" target="_blank" rel="noopener">View on Solscan →</a>` : ''}
    </div>
    ` : `
    <div class="amount-section">
      <div class="amount-label">Amount Due</div>
      <div class="amount">$${displayAmount}</div>
      <div class="currency">USDC on Solana</div>
    </div>

    <div class="details">
      <div class="detail-row">
        <span class="detail-label">Recipient</span>
        <span class="detail-value" title="${merchant_wallet}" onclick="navigator.clipboard.writeText('${merchant_wallet}')">${shortWallet}</span>
      </div>
      ${memo ? `
      <div class="detail-row">
        <span class="detail-label">Memo</span>
        <span class="detail-value memo-value">${escapeHtml(memo)}</span>
      </div>
      ` : ''}
    </div>

    <div class="wallet-options" id="walletOptions">
      <div class="wallet-option" onclick="connectWallet('phantom')">
        <img src="https://raw.githubusercontent.com/nicefiction/Resources/main/phantom.png" alt="Phantom" onerror="this.style.display='none'">
        <span>Phantom</span>
      </div>
      <div class="wallet-option" onclick="connectWallet('solflare')">
        <img src="https://raw.githubusercontent.com/nicefiction/Resources/main/solflare.png" alt="Solflare" onerror="this.style.display='none'">
        <span>Solflare</span>
      </div>
    </div>

    <button class="pay-btn" id="payBtn" onclick="handlePay()">
      Connect Wallet & Pay
    </button>

    <div class="status-msg" id="statusMsg"></div>
    `}
  </div>

  <div class="powered-by">
    Powered by <a href="https://sluicepay.com" target="_blank">Sluice</a> — permissionless payments on Solana
  </div>

  ${status !== 'paid' ? `
  <script src="https://unpkg.com/@solana/web3.js@1.98.0/lib/index.iife.min.js"><\/script>
  <script>
    const LINK_ID = '${id}';
    const MERCHANT_WALLET = '${merchant_wallet}';
    const AMOUNT = ${amount};
    const REDIRECT_URL = ${redirect_url ? `'${redirect_url}'` : 'null'};
    const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    const USDC_DECIMALS = 6;

    const RPC_ENDPOINT = 'https://api.mainnet-beta.solana.com';

    let selectedProvider = null;
    let walletConnected = false;

    const btn = document.getElementById('payBtn');
    const status = document.getElementById('statusMsg');
    const walletOptions = document.getElementById('walletOptions');

    function setStatus(msg, type = '') {
      status.textContent = msg;
      status.className = 'status-msg ' + type;
    }

    function getProvider(name) {
      if (name === 'phantom') {
        if (window.solana && window.solana.isPhantom) return window.solana;
        // Phantom may be in window.phantom.solana
        if (window.phantom && window.phantom.solana) return window.phantom.solana;
        window.open('https://phantom.app/', '_blank');
        return null;
      }
      if (name === 'solflare') {
        if (window.solflare && window.solflare.isSolflare) return window.solflare;
        window.open('https://solflare.com/', '_blank');
        return null;
      }
      return null;
    }

    function handlePay() {
      if (!walletConnected) {
        // Show wallet options
        walletOptions.classList.toggle('visible');
        return;
      }
      // If wallet already connected, proceed to pay
      executePay();
    }

    async function connectWallet(name) {
      try {
        const provider = getProvider(name);
        if (!provider) {
          setStatus('Wallet not found. Please install it.', 'error');
          return;
        }

        setStatus('Connecting wallet...', 'pending');
        await provider.connect();
        selectedProvider = provider;
        walletConnected = true;

        walletOptions.classList.remove('visible');
        const walletAddr = provider.publicKey.toBase58();
        const shortAddr = walletAddr.slice(0, 4) + '..' + walletAddr.slice(-4);
        btn.textContent = 'Pay $' + AMOUNT.toFixed(2) + ' USDC';
        setStatus('Connected: ' + shortAddr, 'success');

        // Auto-proceed to payment
        setTimeout(() => executePay(), 500);
      } catch (err) {
        console.error('Wallet connect error:', err);
        setStatus('Failed to connect wallet', 'error');
      }
    }

    async function executePay() {
      if (!selectedProvider || !selectedProvider.publicKey) {
        setStatus('No wallet connected', 'error');
        return;
      }

      try {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span>Preparing transaction...';
        setStatus('', '');

        const { Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram } = solanaWeb3;

        const connection = new Connection(RPC_ENDPOINT, 'confirmed');
        const payerPubkey = selectedProvider.publicKey;
        const merchantPubkey = new PublicKey(MERCHANT_WALLET);
        const usdcMint = new PublicKey(USDC_MINT);

        // SPL Token Program ID
        const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
        const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');

        // Derive Associated Token Accounts
        function findATA(owner, mint) {
          return PublicKey.findProgramAddressSync(
            [owner.toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), mint.toBuffer()],
            ASSOCIATED_TOKEN_PROGRAM_ID
          )[0];
        }

        const payerATA = findATA(payerPubkey, usdcMint);
        const merchantATA = findATA(merchantPubkey, usdcMint);

        // Check if merchant ATA exists
        btn.innerHTML = '<span class="spinner"></span>Checking accounts...';
        const merchantATAInfo = await connection.getAccountInfo(merchantATA);

        const transaction = new Transaction();

        // If merchant ATA doesn't exist, create it
        if (!merchantATAInfo) {
          // Create Associated Token Account instruction
          const createATAIx = new TransactionInstruction({
            keys: [
              { pubkey: payerPubkey, isSigner: true, isWritable: true },
              { pubkey: merchantATA, isSigner: false, isWritable: true },
              { pubkey: merchantPubkey, isSigner: false, isWritable: false },
              { pubkey: usdcMint, isSigner: false, isWritable: false },
              { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
              { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
            ],
            programId: ASSOCIATED_TOKEN_PROGRAM_ID,
            data: Buffer.from([]),
          });
          transaction.add(createATAIx);
        }

        // SPL Token Transfer instruction
        // transfer instruction = index 3, then 8 bytes le amount
        const amountInSmallestUnit = BigInt(Math.round(AMOUNT * (10 ** USDC_DECIMALS)));
        const amountBuffer = new ArrayBuffer(8);
        const amountView = new DataView(amountBuffer);
        // Write as little-endian uint64
        amountView.setUint32(0, Number(amountInSmallestUnit & BigInt(0xFFFFFFFF)), true);
        amountView.setUint32(4, Number((amountInSmallestUnit >> BigInt(32)) & BigInt(0xFFFFFFFF)), true);

        const transferData = new Uint8Array(9);
        transferData[0] = 3; // Transfer instruction index
        transferData.set(new Uint8Array(amountBuffer), 1);

        const transferIx = new TransactionInstruction({
          keys: [
            { pubkey: payerATA, isSigner: false, isWritable: true },
            { pubkey: merchantATA, isSigner: false, isWritable: true },
            { pubkey: payerPubkey, isSigner: true, isWritable: false },
          ],
          programId: TOKEN_PROGRAM_ID,
          data: transferData,
        });
        transaction.add(transferIx);

        btn.innerHTML = '<span class="spinner"></span>Awaiting approval...';
        setStatus('Please approve the transaction in your wallet', 'pending');

        // Get recent blockhash
        const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = payerPubkey;

        // Sign and send
        const signed = await selectedProvider.signTransaction(transaction);
        btn.innerHTML = '<span class="spinner"></span>Sending transaction...';
        setStatus('Transaction signed, sending...', 'pending');

        const txSignature = await connection.sendRawTransaction(signed.serialize(), {
          skipPreflight: false,
          preflightCommitment: 'confirmed',
        });

        btn.innerHTML = '<span class="spinner"></span>Confirming...';
        setStatus('Confirming on-chain...', 'pending');

        await connection.confirmTransaction({
          signature: txSignature,
          blockhash,
          lastValidBlockHeight,
        }, 'confirmed');

        // Update payment status on server
        try {
          await fetch('/api/links/' + LINK_ID + '/paid', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tx_signature: txSignature,
              payer_wallet: payerPubkey.toBase58(),
            }),
          });
        } catch (e) {
          console.warn('Failed to update server status:', e);
        }

        // Success!
        btn.innerHTML = '✅ Payment Complete!';
        btn.style.background = '#00d4aa';
        setStatus('Transaction: ' + txSignature.slice(0, 16) + '...', 'success');

        // Show Solscan link
        const solscanLink = document.createElement('a');
        solscanLink.href = 'https://solscan.io/tx/' + txSignature;
        solscanLink.target = '_blank';
        solscanLink.rel = 'noopener';
        solscanLink.textContent = 'View on Solscan →';
        solscanLink.style.cssText = 'display:block;text-align:center;margin-top:12px;color:#0088ff;font-size:13px;text-decoration:none;';
        btn.parentNode.insertBefore(solscanLink, btn.nextSibling);

        // Redirect after 3 seconds if redirect_url provided
        if (REDIRECT_URL) {
          setStatus('Redirecting in 3 seconds...', 'success');
          setTimeout(() => {
            window.location.href = REDIRECT_URL;
          }, 3000);
        }

      } catch (err) {
        console.error('Payment error:', err);
        btn.disabled = false;
        btn.textContent = 'Retry Payment';

        if (err.message && err.message.includes('User rejected')) {
          setStatus('Transaction cancelled', 'error');
        } else if (err.message && err.message.includes('insufficient')) {
          setStatus('Insufficient USDC balance', 'error');
        } else {
          setStatus('Payment failed: ' + (err.message || 'Unknown error'), 'error');
        }
      }
    }
  <\/script>
  ` : ''}
</body>
</html>`;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
