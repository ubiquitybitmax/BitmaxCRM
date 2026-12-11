"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logoutController = exports.changeCustomerPasswordController = exports.updateCustomerProfileController = exports.getMeController = exports.registerCustomerController = exports.refreshController = exports.loginController = void 0;
const ApiError_1 = require("../../utils/ApiError");
const asyncHandler_1 = require("../../utils/asyncHandler");
const cookies_1 = require("../../utils/cookies");
const auth_service_1 = require("./auth.service");
function setAuthCookies(res, accessToken, refreshToken) {
    res.cookie(cookies_1.ACCESS_COOKIE_NAME, accessToken, (0, cookies_1.getAccessCookieOptions)());
    res.cookie(cookies_1.REFRESH_COOKIE_NAME, refreshToken, (0, cookies_1.getRefreshCookieOptions)());
}
function clearAuthCookies(res) {
    const { maxAge: _a, ...clearAccess } = (0, cookies_1.getAccessCookieOptions)();
    const { maxAge: _r, ...clearRefresh } = (0, cookies_1.getRefreshCookieOptions)();
    res.clearCookie(cookies_1.ACCESS_COOKIE_NAME, clearAccess);
    res.clearCookie(cookies_1.REFRESH_COOKIE_NAME, clearRefresh);
}
exports.loginController = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const result = await (0, auth_service_1.login)(req.body);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(200).json({
        success: true,
        message: 'Login successful',
        token: result.accessToken,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        user: result.user,
    });
});
exports.refreshController = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const bodyToken = req.body?.refreshToken;
    const cookieToken = req.cookies?.[cookies_1.REFRESH_COOKIE_NAME];
    const rawRefreshToken = cookieToken || bodyToken;
    if (!rawRefreshToken) {
        throw new ApiError_1.ApiError('Refresh token is required', 401);
    }
    const result = await (0, auth_service_1.refreshSession)(rawRefreshToken);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(200).json({
        success: true,
        message: 'Token refreshed',
        token: result.accessToken,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        user: result.user,
    });
});
exports.registerCustomerController = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const customer = await (0, auth_service_1.registerCustomer)(req.body);
    res.status(201).json({
        success: true,
        message: 'Registration successful',
        user: customer,
    });
});
exports.getMeController = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    if (!req.userId) {
        res.status(401).json({
            success: false,
            message: 'Unauthorized',
        });
        return;
    }
    const user = await (0, auth_service_1.getUserById)(req.userId);
    res.status(200).json({
        success: true,
        user,
    });
});
exports.updateCustomerProfileController = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const user = await (0, auth_service_1.updateCustomerProfile)(req.userId, req.tenantId, req.body);
    res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        user,
    });
});
exports.changeCustomerPasswordController = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    await (0, auth_service_1.changeCustomerPassword)(req.userId, req.tenantId, req.body);
    res.status(200).json({
        success: true,
        message: 'Password changed successfully',
    });
});
exports.logoutController = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const bodyToken = req.body?.refreshToken;
    const cookieToken = req.cookies?.[cookies_1.REFRESH_COOKIE_NAME];
    await (0, auth_service_1.revokeRefreshToken)(cookieToken || bodyToken);
    clearAuthCookies(res);
    res.status(200).json({
        success: true,
        message: 'Logout successful. Refresh token revoked and session cookies cleared. Short-lived access tokens expire within 15 minutes.',
    });
});
//# sourceMappingURL=auth.controller.js.map