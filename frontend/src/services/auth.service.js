const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
export const AUTH_EXPIRED_EVENT = 'crm-auth-expired';
export class AuthApiError extends Error {
    status;
    constructor(message, status) {
        super(message);
        this.name = 'AuthApiError';
        this.status = status;
    }
}
let refreshInFlight = null;
async function refreshAccessToken() {
    if (refreshInFlight) {
        return refreshInFlight;
    }
    refreshInFlight = (async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });
            return response.ok;
        }
        catch {
            return false;
        }
        finally {
            refreshInFlight = null;
        }
    })();
    return refreshInFlight;
}
export async function apiRequest(path, options = {}, { allowRefreshRetry = true, notifyOnUnauthorized = true } = {}) {
    const executeFetch = () => fetch(`${API_BASE_URL}${path}`, {
        ...options,
        cache: 'no-store',
        credentials: 'include', // Send HttpOnly access_token / refresh_token cookies
        headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(options.headers || {}),
        },
    });
    let response = await executeFetch();
    if (response.status === 401 && allowRefreshRetry) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
            response = await executeFetch();
        }
    }
    let payload = null;
    try {
        payload = (await response.json());
    }
    catch {
        payload = null;
    }
    if (!response.ok) {
        if (response.status === 401 && notifyOnUnauthorized) {
            window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
        }
        const message = payload?.message || `Request failed with status ${response.status}`;
        throw new AuthApiError(message, response.status);
    }
    if (!payload) {
        throw new AuthApiError('Empty response from server', response.status);
    }
    return payload;
}
export const authService = {
    async login(credentials) {
        const body = {
            email: credentials.email.trim(),
            password: credentials.password,
        };
        if (credentials.tenantIdentifier?.trim()) {
            body.tenantIdentifier = credentials.tenantIdentifier.trim();
        }
        return apiRequest('/auth/login', {
            method: 'POST',
            body: JSON.stringify(body),
        }, { allowRefreshRetry: false, notifyOnUnauthorized: false });
    },
    async refresh() {
        return apiRequest('/auth/refresh', { method: 'POST' }, { allowRefreshRetry: false, notifyOnUnauthorized: false });
    },
    async registerCustomer(payload) {
        const body = {
            name: payload.name.trim(),
            email: payload.email.trim(),
            password: payload.password,
        };
        if (payload.tenantIdentifier?.trim()) {
            body.tenantIdentifier = payload.tenantIdentifier.trim();
        }
        return apiRequest('/auth/customer/register', {
            method: 'POST',
            body: JSON.stringify(body),
        }, { allowRefreshRetry: false, notifyOnUnauthorized: false });
    },
    async getMe() {
        const data = await apiRequest('/auth/me', { method: 'GET' }, { allowRefreshRetry: true, notifyOnUnauthorized: false });
        const user = data.user || data.data;
        if (!user) {
            throw new AuthApiError('Unable to load user profile', 500);
        }
        return user;
    },
    async updateCustomerProfile(payload) {
        return apiRequest('/auth/profile', {
            method: 'PATCH',
            body: JSON.stringify({ name: payload.name.trim() }),
        });
    },
    async changeCustomerPassword(payload) {
        return apiRequest('/auth/profile/password', {
            method: 'PATCH',
            body: JSON.stringify({
                currentPassword: payload.currentPassword,
                newPassword: payload.newPassword,
            }),
        });
    },
    async logout() {
        return apiRequest('/auth/logout', { method: 'POST' }, { allowRefreshRetry: false, notifyOnUnauthorized: false });
    },
};
