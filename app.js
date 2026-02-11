/**
 * PROJECT: Polymarket Live Stream
 * AUTHOR: Polychads (@polychadsbot)
 * VERSION: 1.0.0
 * Verified & Hardcoded Core Logic
 */

const POLYCHADS_CREDITS = "Developed by @polychadsbot";
console.log(`%c 🚀 POLYCHADS_LIVE_STREAM_v1.0.0 %c ${POLYCHADS_CREDITS} `, 'background: #000; color: #0f0; font-weight: bold; border: 1px solid #0f0;', 'background: #0f0; color: #000; font-weight: bold;');

// Direct Connection (Public Data Stream)
const WS_URL = 'wss://ws-live-data.polymarket.com';
const MAX_TRADES = 1000;

const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const feedList = document.getElementById('feed-list');
const statVolume = document.getElementById('stat-volume');     // New: Total volume stat
const statTrades = document.getElementById('stat-trades');     // New: Total trades stat

let ws;
let reconnectTimer;
let totalVolume = 0; // New: Initialize total volume
let totalTrades = 0; // New: Initialize total trades

function connect() {
    console.log(`[Polychads] Initializing connection to Polymarket...`);
    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
        updateStatus('connected');
        console.log('[Polychads] WebSocket Stream Active');

        // Subscribe to trades
        const msg = {
            action: "subscribe",
            subscriptions: [
                {
                    topic: "activity",
                    type: "trades"
                }
            ]
        };
        ws.send(JSON.stringify(msg));
    };

    ws.onclose = () => {
        updateStatus('disconnected');
        console.log('Disconnected. Reconnecting in 3s...');
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connect, 3000);
    };

    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        ws.close();
    };

    ws.onmessage = (event) => {
        // DEBUG: Log Raw Data
        // console.log("RAW:", event.data); 
        try {
            const data = JSON.parse(event.data);
            // console.log("PARSED:", data);
            handleMessage(data);
        } catch (e) {
            console.error('Error parsing message:', e);
        }
    };
}

function updateStatus(status) {
    if (status === 'connected') {
        statusDot.className = 'status-dot connected';
        statusText.textContent = 'Live';
        statusText.style.color = '#e0e0e0';
    } else {
        statusDot.className = 'status-dot disconnected';
        statusText.textContent = 'Reconnecting...';
        statusText.style.color = '#ff3333';
    }
}

function handleMessage(data) {
    // Only process trade events
    if (data.topic === 'activity' && data.type === 'trades' && data.payload) {
        console.log('Trade Payload:', data.payload); // Log for user verification
        // payload can be a single object or an array?
        // Based on API docs, "trades" event usually has a single trade in payload or list.
        // Let's inspect the payload. Usually it's a single object for "activity" channel.
        // But let's handle if it's a list just in case, though the Python code treated it as single object.
        addTrade(data.payload);
    }
}

function addTrade(trade) {
    // Fallback for missing data
    const side = trade.side || 'BUY';
    const size = parseFloat(trade.size || 0);
    const price = parseFloat(trade.price || 0);
    const value = size * price;
    const marketSlug = trade.market_slug || trade.asset || 'unknown-market';
    const marketName = formatMarketName(marketSlug);
    const timestamp = trade.timestamp || Date.now();

    // Extract Wallet
    // Check 'trader' object first, then 'proxyWallet'
    let wallet = '';
    if (trade.trader && trade.trader.address) {
        wallet = trade.trader.address;
    } else if (trade.proxyWallet) {
        wallet = trade.proxyWallet;
    } else {
        wallet = '0x0000000000000000000000000000000000000000'; // Default
    }
    const shortWallet = wallet.slice(0, 6) + '...' + wallet.slice(-4);

    // Update Stats
    totalVolume += value;
    totalTrades += 1;
    updateStats();

    // Create Row (Minimal)
    const row = document.createElement('div');
    const sideType = (side.toLowerCase() === 'buy' || side.toLowerCase() === 'sell') ? side.toLowerCase() : 'other';
    row.className = `trade-row row-${sideType}`;

    // Tiers
    if (value >= 1000) row.classList.add('tier-gold');
    else if (value >= 100) row.classList.add('tier-purple');

    row.setAttribute('data-market', marketName);
    row.style.display = 'flex';

    // Simplified Colors
    const sideClass = (side.toUpperCase() === 'BUY') ? 'text-buy' :
        (side.toUpperCase() === 'SELL') ? 'text-sell' : 'text-other';

    // Row HTML: Two Lines (Top: Side/Value, Bottom: Wallet/Shares)
    row.innerHTML = `
        <div class="row-top">
            <span class="row-side ${sideClass}">${side.toUpperCase()}</span>
            <span class="row-value">$${Math.round(value).toLocaleString()}</span>
        </div>
            <span class="row-wallet">
                <a href="https://polymarket.com/profile/${wallet}" target="_blank">${shortWallet}</a>
            </span>
            <span class="row-shares">${Math.round(size).toLocaleString()} @ ${price < 1 ? Math.round(price * 100) + '¢' : '$' + price.toFixed(2)}</span>
        </div>
    `;

    // Prepend to list
    feedList.insertBefore(row, feedList.firstChild);

    // Limit list size
    if (feedList.children.length > MAX_TRADES) {
        feedList.removeChild(feedList.lastChild);
    }
}

function updateStats() {
    statVolume.textContent = '$' + new Intl.NumberFormat('en-US', {
        maximumFractionDigits: 0,
        minimumFractionDigits: 0
    }).format(totalVolume);

    statTrades.textContent = new Intl.NumberFormat('en-US').format(totalTrades);
}

function formatMarketName(slug) {
    if (!slug) return 'Unknown Market'; // Changed from '' to 'Unknown Market'
    return slug.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

function formatPrice(price) {
    // Format as currency or probability (0.00 - 1.00)
    // Polymarket prices are usually 0-1 (cents).
    // Let's display as $0.xx
    return '$' + price.toFixed(2);
}

function formatNumber(num) {
    return new Intl.NumberFormat('en-US', {
        maximumFractionDigits: 2,
        minimumFractionDigits: 0
    }).format(num);
}

// Heartbeat Logic
function startHeartbeat() {
    stopHeartbeat();
    heartbeatInterval = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
            // Polymarket usually expects a ping frame or just activity. 
            // Some WS servers expect a specific JSON. 
            // Standard WS ping/pong is handled by browser/server usually but we can send application level ping.
            // If server doesn't support it, it might close connection? 
            // Safe bet is usually no-op if protocol not known, but user requested it.
            // Let's send a minimal valid JSON or "ping".
            // NOTE: Polymarket CLOB API uses "PING" / "PONG" but wss-live-data might vary.
            // Let's try standard text "PING".
            ws.send("PING");
            console.log("Sent PING");
        }
    }, 5000);
}

function stopHeartbeat() {
    if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
    }
}

// Start connection
connect();
