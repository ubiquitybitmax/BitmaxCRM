"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = authenticate;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const user_model_1 = require("../modules/users/user.model");
const tenant_model_1 = require("../modules/tenants/tenant.model");
const ApiError_1 = require("../utils/ApiError");
const cookies_1 = require("../utils/cookies");
const jwt_1 = require("../utils/jwt");
function extractAccessToken(req) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const bearer = authHeader.slice(7).trim();
        if (bearer) {
            return bearer;
        }
    }
    const cookieToken = req.cookies?.[cookies_1.ACCESS_COOKIE_NAME];
    if (cookieToken) {
        return cookieToken;
    }
    return null;
}
async function authenticate(req, _res, next) {
    try {
        const token = extractAccessToken(req);
        if (!token) {
            throw new ApiError_1.ApiError('Authentication required: no access token provided', 401);
        }
        const decoded = (0, jwt_1.verifyAccessToken)(token);
        const user = await user_model_1.User.findById(decoded.userId).select('role tenantId isActive');
        if (!user) {
            throw new ApiError_1.ApiError('User account no longer exists', 401);
        }
        if (!user.isActive) {
            throw new ApiError_1.ApiError('Your account has been deactivated', 403);
        }
        if (user.role !== user_model_1.UserRole.SUPER_ADMIN) {
            const tenant = await tenant_model_1.Tenant.findById(user.tenantId).select('isActive');
            if (!tenant || !tenant.isActive) {
                throw new ApiError_1.ApiError('Your organization account is inactive', 403);
            }
        }
        req.userId = user._id.toString();
        req.role = user.role;
        req.tenantId = user.tenantId ? user.tenantId.toString() : null;
        next();
    }
    catch (error) {
        if (error instanceof jsonwebtoken_1.default.TokenExpiredError) {
            next(new ApiError_1.ApiError('Access token expired', 401));
        }
        else if (error instanceof jsonwebtoken_1.default.JsonWebTokenError) {
            next(new ApiError_1.ApiError('Invalid access token', 401));
        }
        else {
            next(error);
        }
    }
}
//# sourceMappingURL=auth.middleware.js.map