"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateLogin = validateLogin;
exports.validateCustomerRegistration = validateCustomerRegistration;
exports.validateCustomerProfile = validateCustomerProfile;
exports.validateCustomerPassword = validateCustomerPassword;
const zod_1 = require("zod");
const loginSchema = zod_1.z.object({
    email: zod_1.z.string().trim().min(1, 'Email is required').email('Please provide a valid email address'),
    password: zod_1.z.string().min(6, 'Password must be at least 6 characters long'),
    tenantIdentifier: zod_1.z.string().trim().min(1, 'Tenant identifier cannot be empty').optional(),
});
const registerCustomerSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(1, 'Name is required'),
    email: zod_1.z.string().trim().min(1, 'Email is required').email('Please provide a valid email address'),
    password: zod_1.z.string().min(6, 'Password must be at least 6 characters long'),
    tenantIdentifier: zod_1.z.string().trim().min(1, 'Tenant identifier cannot be empty').optional(),
});
const customerProfileSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(1, 'Name is required').max(120, 'Name must be 120 characters or fewer'),
}).strict();
const customerPasswordSchema = zod_1.z.object({
    currentPassword: zod_1.z.string().min(1, 'Current password is required'),
    newPassword: zod_1.z.string().min(6, 'New password must be at least 6 characters long').max(128, 'New password is too long'),
}).strict().refine((value) => value.currentPassword !== value.newPassword, {
    message: 'New password must be different from the current password',
});
function validateLogin(req, res, next) {
    const result = loginSchema.safeParse(req.body ?? {});
    if (!result.success) {
        res.status(400).json({
            success: false,
            message: result.error.issues[0]?.message || 'Invalid login request',
        });
        return;
    }
    req.body = result.data;
    next();
}
function validateCustomerRegistration(req, res, next) {
    const rawBody = (req.body ?? {});
    if (rawBody.role !== undefined) {
        res.status(400).json({
            success: false,
            message: 'Role cannot be specified during customer registration',
        });
        return;
    }
    const result = registerCustomerSchema.safeParse(rawBody);
    if (!result.success) {
        res.status(400).json({
            success: false,
            message: result.error.issues[0]?.message || 'Invalid registration data',
        });
        return;
    }
    req.body = result.data;
    next();
}
function validateCustomerProfile(req, res, next) {
    const result = customerProfileSchema.safeParse(req.body ?? {});
    if (!result.success) {
        res.status(400).json({
            success: false,
            message: result.error.issues[0]?.message || 'Invalid profile data',
        });
        return;
    }
    req.body = result.data;
    next();
}
function validateCustomerPassword(req, res, next) {
    const result = customerPasswordSchema.safeParse(req.body ?? {});
    if (!result.success) {
        res.status(400).json({
            success: false,
            message: result.error.issues[0]?.message || 'Invalid password data',
        });
        return;
    }
    req.body = result.data;
    next();
}
//# sourceMappingURL=auth.validation.js.map