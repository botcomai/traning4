// ==========================================
// ADMIN HQ: CORE LOGIC
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
    // 1. Verify Authorization immediately (double lock)
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        window.location.href = "admin-login.html";
        return;
    }

    const { data: dbData } = await supabase.from('users').select('role').eq('id', user.id).single();
    if (!dbData || dbData.role !== 'admin') {
        window.location.href = "admin-login.html";
        return;
    }

    // Clearance verified. Load the first tab.
    loadOverviewStats();
});

function adminLogout() {
    supabase.auth.signOut().then(() => {
        window.location.href = "admin-login.html";
    });
}

function switchTab(tabId) {
    // Update Nav UI
    document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active'));
    event.currentTarget.classList.add('active');

    // Update Panes
    document.querySelectorAll('.dashboard-panel').forEach(p => p.classList.remove('active'));
    document.getElementById('tab-' + tabId).classList.add('active');

    // Load Data
    if(tabId === 'overview') loadOverviewStats();
    if(tabId === 'orders') loadOrders();
    if(tabId === 'manual') loadManualFunding();
    if(tabId === 'support') loadSupportTickets();
    if(tabId === 'users') loadUsers();
}

function hardRefresh() {
    // Determine active tab and force a refresh of the DB queries
    if(document.getElementById('tab-overview').classList.contains('active')) return loadOverviewStats();
    if(document.getElementById('tab-orders').classList.contains('active')) return loadOrders();
    if(document.getElementById('tab-manual').classList.contains('active')) return loadManualFunding();
    if(document.getElementById('tab-support').classList.contains('active')) return loadSupportTickets();
    if(document.getElementById('tab-users').classList.contains('active')) return loadUsers();
}

// ==========================================
// TAB 0: OVERVIEW ANALYTICS
// ==========================================
async function loadOverviewStats() {
    
    // Setup Today's ISO Timeline string for > Operations
    const today = new Date();
    today.setHours(0,0,0,0);
    const startOfTodayISO = today.toISOString();

    // 1. Total Users
    const { count: userCount } = await supabase.from('users').select('*', { count: 'exact', head: true });
    document.getElementById("metric-users").innerText = userCount || 0;

    // 2. Lifetime Transactions (Wallet Fundings)
    // We'll calculate the sum logic by pulling completed transactions
    const { data: txData } = await supabase.from('transactions').select('amount').eq('status', 'completed');
    let totalLifeTx = 0;
    if(txData) {
        txData.forEach(tx => totalLifeTx += parseFloat(tx.amount || 0));
    }
    document.getElementById("metric-tx").innerText = "₵" + totalLifeTx.toFixed(2);

    // 3. Today's Revenue (Processing sum of today's completed funding)
    const { data: todayTxData } = await supabase.from('transactions')
        .select('amount')
        .eq('status', 'completed')
        .gte('created_at', startOfTodayISO);
    
    let totalSalesToday = 0;
    if(todayTxData) {
        todayTxData.forEach(tx => totalSalesToday += parseFloat(tx.amount || 0));
    }
    document.getElementById("metric-sales").innerText = "₵" + totalSalesToday.toFixed(2);

    // 4. Today's Bundle Orders (Count)
    const { count: orderCountToday } = await supabase.from('orders')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', startOfTodayISO);
    document.getElementById("metric-orders").innerText = orderCountToday || 0;

    // 5. Recent Resgistrations Table Mini-view
    const tbody = document.getElementById("overviewRecentUsersBody");
    tbody.innerHTML = `<tr><td colspan="4" class="state-msg">Fetching newest users...</td></tr>`;

    const { data: recentUsers } = await supabase
        .from('users')
        .select('first_name, last_name, email, phone, created_at')
        .order('created_at', { ascending: false })
        .limit(5);

    if(!recentUsers || recentUsers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="state-msg">No recent registrations found.</td></tr>`;
        return;
    }

    let html = '';
    recentUsers.forEach(u => {
        const d = new Date(u.created_at).toLocaleDateString();
        html += `
            <tr>
                <td><strong>${u.first_name || ''} ${u.last_name || ''}</strong></td>
                <td>${u.email}</td>
                <td>${u.phone || 'N/A'}</td>
                <td style="font-size:12px; color:#64748b;">${d}</td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

// ==========================================
// TAB 1: DATA ORDERS
// ==========================================
async function loadOrders() {
    const tbody = document.getElementById("ordersTableBody");
    tbody.innerHTML = `<tr><td colspan="6" class="state-msg">Fetching network orders...</td></tr>`;

    // Fetch ONLY pending orders that an admin needs to process
    const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('status', 'false')
        .order('created_at', { ascending: false });

    if (error) {
        tbody.innerHTML = `<tr><td colspan="6" class="state-msg" style="color:red!important;">Error: ${error.message}</td></tr>`;
        return;
    }

    if (!data || data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="state-msg">Zero pending orders in queue.</td></tr>`;
        return;
    }

    let html = '';
    data.forEach(o => {
        const d = new Date(o.created_at).toLocaleString();
        html += `
            <tr>
                <td style="font-family:monospace; color:#64748b;">${o.id.substring(0,8)}...</td>
                <td><strong>${o.phone}</strong></td>
                <td><span class="status-badge" style="background:#eef2ff; color:#4f46e5;">${o.network}</span></td>
                <td>${o.plan}</td>
                <td style="font-size:12px;">${d}</td>
                <td>
                    <button class="action-btn btn-approve" onclick="fulfillOrder('${o.id}')">Mark FULFILLED</button>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

async function fulfillOrder(orderId) {
    if(!confirm("Are you sure you want to mark this data order as FULFILLED? This will trigger the completed SMS text to the user.")) return;
    
    // Updating 'status' to 'true' will trigger the PostgreSQL SMS webhook automatically.
    await supabase.from('orders').update({ status: 'true' }).eq('id', orderId);
    loadOrders();
}

// ==========================================
// TAB 2: MANUAL FUNDING
// ==========================================
async function loadManualFunding() {
    const tbody = document.getElementById("manualTableBody");
    tbody.innerHTML = `<tr><td colspan="5" class="state-msg">Fetching manual transfers...</td></tr>`;

    // Fetch pending manual transfers
    const { data, error } = await supabase
        .from('transactions')
        .select('*, users(email)')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="state-msg">Zero manual transfers awaiting approval.</td></tr>`;
        return;
    }

    let html = '';
    data.forEach(t => {
        const d = new Date(t.created_at).toLocaleString();
        html += `
            <tr>
                <td style="font-family:monospace; color:#64748b;">${t.id.substring(0,8)}...</td>
                <td>${t.users?.email || 'Unknown User'}</td>
                <td><strong style="color:#059669;">₵ ${t.amount}</strong></td>
                <td style="font-size:12px;">${d}</td>
                <td>
                    <button class="action-btn btn-approve" onclick="approveFunding('${t.id}', '${t.user_id}', ${t.amount})">Approve Credit</button>
                    <button class="action-btn btn-reject" onclick="rejectFunding('${t.id}')">Reject</button>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

async function approveFunding(txId, userId, amount) {
    if(!confirm(`Approve adding ₵${amount} to this user's wallet?`)) return;

    // 1. Mark transaction as completed
    await supabase.from('transactions').update({ status: 'completed' }).eq('id', txId);
    
    // 2. Safely read current wallet balance
    const { data: u } = await supabase.from('users').select('wallet_balance').eq('id', userId).single();
    const newBal = (parseFloat(u.wallet_balance || 0) + parseFloat(amount)).toFixed(2);
    
    // 3. Update User's balance completely
    await supabase.from('users').update({ wallet_balance: newBal }).eq('id', userId);
    
    alert("Funds successfully deposited to user wallet.");
    loadManualFunding();
}

async function rejectFunding(txId) {
    if(!confirm("Are you sure you want to reject this manual transfer constraint?")) return;
    await supabase.from('transactions').update({ status: 'failed' }).eq('id', txId);
    loadManualFunding();
}

// ==========================================
// TAB 3: SUPPORT TICKETS
// ==========================================
async function loadSupportTickets() {
    const tbody = document.getElementById("supportTableBody");
    tbody.innerHTML = `<tr><td colspan="5" class="state-msg">Fetching active support tickets...</td></tr>`;

    // Fetch tickets that still need reviewing
    const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('status', 'checking')
        .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="state-msg">Zero active support tickets. The queue is completely clear.</td></tr>`;
        return;
    }

    let html = '';
    data.forEach(t => {
        // Build screenshot URL
        const { data: publicUrlData } = supabase.storage.from('support_media').getPublicUrl(t.screenshot_url);
        const imgUrl = publicUrlData.publicUrl;

        html += `
            <tr>
                <td style="font-family:monospace; color:#64748b;">${t.id.substring(0,8)}</td>
                <td><strong>${t.phone_number}</strong></td>
                <td style="max-width:300px;">${t.issue_description}</td>
                <td>
                    <button class="action-btn btn-view" onclick="openImageModal('${imgUrl}')">View Image</button>
                </td>
                <td>
                    <button class="action-btn btn-approve" onclick="resolveTicket('${t.id}', 'approved')">Approve Issue</button>
                    <button class="action-btn btn-reject" onclick="resolveTicket('${t.id}', 'false')">Mark Invalid</button>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

async function resolveTicket(ticketId, finalStatus) {
    if(!confirm(`Are you sure you want to mark this ticket as ${finalStatus.toUpperCase()}? This will text the user's phone.`)) return;
    
    // Changing the status will trigger the public.trigger_ticket_sms Postgres function!
    await supabase.from('support_tickets').update({ status: finalStatus }).eq('id', ticketId);
    loadSupportTickets();
}

// Image Modal Logic
function openImageModal(imgSrc) {
    document.getElementById("modalImg").src = imgSrc;
    document.getElementById("imageModal").style.display = "block";
}
function closeModal() {
    document.getElementById("imageModal").style.display = "none";
}

// ==========================================
// TAB 4: USERS DATABASE
// ==========================================
async function loadUsers() {
    const tbody = document.getElementById("usersTableBody");
    tbody.innerHTML = `<tr><td colspan="5" class="state-msg">Syncing User Database...</td></tr>`;

    const { data, error } = await supabase
        .from('users')
        .select('first_name, last_name, email, phone, wallet_balance, role')
        .order('wallet_balance', { ascending: false })
        .limit(100); // Limit to top 100 wealthiest for speed

    if (error || !data) {
        tbody.innerHTML = `<tr><td colspan="5" class="state-msg">Database failure.</td></tr>`;
        return;
    }

    let html = '';
    data.forEach(u => {
        const isAdm = u.role === 'admin' ? '<span class="status-badge status-approved">ADMIN</span>' : '<span class="status-badge status-checking">MEMBER</span>';
        html += `
            <tr>
                <td><strong>${u.first_name || ''} ${u.last_name || ''}</strong></td>
                <td>${u.email}</td>
                <td>${u.phone || 'N/A'}</td>
                <td><strong>₵ ${u.wallet_balance || '0.00'}</strong></td>
                <td>${isAdm}</td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}
