/**
 * Main Application Orchestrator & State Management
 */

window.currentUser = null;
window.activeTab = 'pos';

document.addEventListener('DOMContentLoaded', async () => {
    // Check if user is logged in
    await checkAuth();

    // Listen for unauthorized events from api.js
    window.addEventListener('auth:unauthorized', () => {
        showLoginOverlay();
    });
});

/**
 * Verify authentication session
 */
async function checkAuth() {
    try {
        const res = await api.get('/api/auth/me');
        if (res.user) {
            handleLoginSuccess(res.user);
        } else {
            showLoginOverlay();
        }
    } catch (err) {
        showLoginOverlay();
    }
}

/**
 * Switch active navigation tab
 */
function switchTab(tabName) {
    window.activeTab = tabName;

    // Update nav links
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.tab === tabName);
    });

    // Update view sections
    document.querySelectorAll('.view-section').forEach(section => {
        section.classList.toggle('active', section.id === `view-${tabName}`);
    });

    // Call tab-specific loader
    if (tabName === 'pos') {
        if (typeof initPOS === 'function') initPOS();
    } else if (tabName === 'workflow') {
        if (typeof loadWorkflowBoard === 'function') loadWorkflowBoard();
    } else if (tabName === 'pickup') {
        if (typeof initPickupDesk === 'function') initPickupDesk();
    } else if (tabName === 'orders') {
        if (typeof loadOrdersArchive === 'function') loadOrdersArchive();
    } else if (tabName === 'customers') {
        if (typeof loadCustomersList === 'function') loadCustomersList();
    } else if (tabName === 'services') {
        if (typeof loadServicesCatalog === 'function') loadServicesCatalog();
    } else if (tabName === 'expenses') {
        if (typeof loadExpensesList === 'function') loadExpensesList();
    } else if (tabName === 'reports') {
        if (typeof initReportsDashboard === 'function') initReportsDashboard();
    } else if (tabName === 'settings') {
        if (typeof loadShopSettings === 'function') loadShopSettings();
    }
}

/**
 * Handle Login Submission
 */
async function submitLogin() {
    const usernameInput = document.getElementById('login-username');
    const passwordInput = document.getElementById('login-password');
    const errorBox = document.getElementById('login-error-msg');

    const username = usernameInput?.value.trim();
    const password = passwordInput?.value;

    if (!username || !password) {
        if (errorBox) {
            errorBox.innerText = 'يرجى إدخال اسم المستخدم وكلمة المرور';
            errorBox.style.display = 'block';
        }
        return;
    }

    try {
        if (errorBox) errorBox.style.display = 'none';
        const res = await api.post('/api/auth/login', { username, password });

        if (res.token) {
            localStorage.setItem('laundry_token', res.token);
        }

        handleLoginSuccess(res.user);
        hideLoginOverlay();
        showToast(`مرحباً بك يا ${res.user.full_name}`, 'success');
    } catch (err) {
        if (errorBox) {
            errorBox.innerText = err.message || 'فشل تسجيل الدخول';
            errorBox.style.display = 'block';
        }
    }
}

/**
 * After successful login
 */
async function handleLoginSuccess(user) {
    window.currentUser = user;
    localStorage.setItem('laundry_user', JSON.stringify(user));

    // Update user info in header
    const nameEl = document.getElementById('header-user-name');
    const roleEl = document.getElementById('header-user-role');
    if (nameEl) nameEl.innerText = user.full_name;
    if (roleEl) {
        roleEl.innerText = user.role === 'admin' ? 'مدير النظام' : 'كاشير';
        roleEl.className = `user-role-tag ${user.role === 'admin' ? 'admin' : ''}`;
    }

    // Role-based UI visibility: hide Admin-only tabs for cashiers
    const adminNavItems = document.querySelectorAll('.admin-only');
    adminNavItems.forEach(item => {
        item.style.display = user.role === 'admin' ? 'flex' : 'none';
    });

    hideLoginOverlay();

    // Load initial settings
    await loadShopSettings();

    // Default to POS tab
    switchTab('pos');
}

/**
 * Logout
 */
async function executeLogout() {
    try {
        await api.post('/api/auth/logout');
    } catch (e) {
        // ignore
    }
    localStorage.removeItem('laundry_token');
    localStorage.removeItem('laundry_user');
    window.currentUser = null;
    showLoginOverlay();
    showToast('تم تسجيل الخروج بنجاح', 'info');
}

function showLoginOverlay() {
    const overlay = document.getElementById('login-overlay');
    if (overlay) {
        overlay.style.display = 'flex';
        document.getElementById('login-username')?.focus();
    }
}

function hideLoginOverlay() {
    const overlay = document.getElementById('login-overlay');
    if (overlay) overlay.style.display = 'none';
}

window.switchTab = switchTab;
window.submitLogin = submitLogin;
window.executeLogout = executeLogout;
window.showLoginOverlay = showLoginOverlay;
window.hideLoginOverlay = hideLoginOverlay;
