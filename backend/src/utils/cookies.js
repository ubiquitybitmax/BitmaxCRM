"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REFRESH_COOKIE_MAX_AGE_MS = exports.ACCESS_COOKIE_MAX_AGE_MS = exports.REFRESH_COOKIE_NAME = exports.ACCESS_COOKIE_NAME = void 0;
exports.getAccessCookieOptions = getAccessCookieOptions;
exports.getRefreshCookieOptions = getRefreshCookieOptions;
const env_1 = require("../config/env");
exports.ACCESS_COOKIE_NAME = 'access_token';
exports.REFRESH_COOKIE_NAME = 'refresh_token';
exports.ACCESS_COOKIE_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes
exports.REFRESH_COOKIE_MAX_AGE_MS = 15 * 24 * 60 * 60 * 1000; // 15 days
function getAccessCookieOptions() {
    return {
        httpOnly: true,
        secure: env_1.env.nodeEnv === 'production',
        sameSite: env_1.env.nodeEnv === 'production' ? 'none' : 'lax',
        path: '/',
        maxAge: exports.ACCESS_COOKIE_MAX_AGE_MS,
    };
}
function getRefreshCookieOptions() {
    return {
        httpOnly: true,
        secure: env_1.env.nodeEnv === 'production',
        sameSite: env_1.env.nodeEnv === 'production' ? 'none' : 'lax',
        path: '/api/auth',
        maxAge: exports.REFRESH_COOKIE_MAX_AGE_MS,
    };
}
//# sourceMappingURL=cookies.js.map