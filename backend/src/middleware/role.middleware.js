"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAgentOrAbove = exports.requireSupervisorOrAbove = exports.requireTenantAdmin = exports.requireSuperAdmin = void 0;
exports.authorize = authorize;
exports.requireOwnCustomerResource = requireOwnCustomerResource;
const user_model_1 = require("../modules/users/user.model");
const ApiError_1 = require("../utils/ApiError");
function authorize(...allowedRoles) {
    const roles = allowedRoles.flat();
    return (req, _res, next) => {
        if (!req.userId || !req.role) {
            next(new ApiError_1.ApiError('Authentication required', 401));
            return;
        }
        if (!roles.includes(req.role)) {
            next(new ApiError_1.ApiError('Insufficient permissions for this resource', 403));
            return;
        }
        next();
    };
}
function requireOwnCustomerResource(paramKey = 'customerId') {
    return (req, _res, next) => {
        if (!req.userId || !req.role) {
            next(new ApiError_1.ApiError('Authentication required', 401));
            return;
        }
        if (req.role === user_model_1.UserRole.CUSTOMER) {
            const targetId = req.params?.[paramKey] ||
                req.body?.[paramKey] ||
                req.query?.[paramKey];
            if (targetId && String(targetId) !== String(req.userId)) {
                next(new ApiError_1.ApiError('Access denied: customers can only access their own resources', 403));
                return;
            }
        }
        next();
    };
}
exports.requireSuperAdmin = authorize(user_model_1.UserRole.SUPER_ADMIN);
exports.requireTenantAdmin = authorize(user_model_1.UserRole.TENANT_ADMIN);
exports.requireSupervisorOrAbove = authorize(user_model_1.UserRole.TENANT_ADMIN, user_model_1.UserRole.SUPERVISOR);
exports.requireAgentOrAbove = authorize(user_model_1.UserRole.TENANT_ADMIN, user_model_1.UserRole.SUPERVISOR, user_model_1.UserRole.AGENT);
//# sourceMappingURL=role.middleware.js.map