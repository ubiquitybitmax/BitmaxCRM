"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.enforceTenantIsolation = enforceTenantIsolation;
const user_model_1 = require("../modules/users/user.model");
const ApiError_1 = require("../utils/ApiError");
/**
 * Enforces tenant isolation on tenant-scoped routes.
 * - super_admin retains platform-wide access
 * - all other roles must have a verified req.tenantId and cannot override it
 *   via request params, body, or query parameters
 */
function enforceTenantIsolation(req, _res, next) {
    if (!req.userId || !req.role) {
        next(new ApiError_1.ApiError('Authentication required', 401));
        return;
    }
    if (req.role === user_model_1.UserRole.SUPER_ADMIN) {
        next();
        return;
    }
    if (!req.tenantId) {
        next(new ApiError_1.ApiError('Tenant context missing for authenticated user', 403));
        return;
    }
    const bodyTenantId = req.body?.tenantId;
    const suppliedTenantId = req.params?.tenantId || bodyTenantId || req.query?.tenantId;
    if (suppliedTenantId && String(suppliedTenantId) !== String(req.tenantId)) {
        next(new ApiError_1.ApiError('Access denied: cross-tenant access is forbidden', 403));
        return;
    }
    next();
}
//# sourceMappingURL=tenant.middleware.js.map