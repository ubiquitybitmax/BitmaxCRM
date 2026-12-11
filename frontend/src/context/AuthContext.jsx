import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useEffect, useState, } from 'react';
import { AUTH_EXPIRED_EVENT, AuthApiError, authService, } from '../services/auth.service';
const AuthContext = createContext(undefined);
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [sessionMessage, setSessionMessage] = useState(null);
    const refreshSession = useCallback(async () => {
        try {
            const currentUser = await authService.getMe();
            setUser(currentUser);
            return currentUser;
        }
        catch (error) {
            setUser(null);
            if (error instanceof AuthApiError && error.status === 401) {
                return null;
            }
            return null;
        }
    }, []);
    // Hydrate authenticated session from HttpOnly cookie on initial mount / page refresh
    useEffect(() => {
        let active = true;
        const initAuth = async () => {
            try {
                const currentUser = await authService.getMe();
                if (active) {
                    setUser(currentUser);
                }
            }
            catch {
                if (active) {
                    setUser(null);
                }
            }
            finally {
                if (active) {
                    setIsLoading(false);
                }
            }
        };
        void initAuth();
        return () => {
            active = false;
        };
    }, []);
    // Listen for 401 token-expiration events from API calls
    useEffect(() => {
        const handleExpired = () => {
            setUser(null);
            setSessionMessage('Your session has expired. Please sign in again.');
        };
        window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
        return () => {
            window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
        };
    }, []);
    const login = useCallback(async (credentials) => {
        setSessionMessage(null);
        const response = await authService.login(credentials);
        setUser(response.user);
        return response.user;
    }, []);
    const logout = useCallback(async () => {
        try {
            await authService.logout();
        }
        finally {
            setUser(null);
            setSessionMessage(null);
        }
    }, []);
    const clearSessionMessage = useCallback(() => {
        setSessionMessage(null);
    }, []);
    const updateUser = useCallback((updates) => {
        setUser((currentUser) => currentUser ? { ...currentUser, ...updates } : currentUser);
    }, []);
    return (_jsx(AuthContext.Provider, { value: {
            user,
            isAuthenticated: Boolean(user),
            isLoading,
            sessionMessage,
            clearSessionMessage,
            login,
            logout,
            refreshSession,
            updateUser,
        }, children: children }));
}
export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
