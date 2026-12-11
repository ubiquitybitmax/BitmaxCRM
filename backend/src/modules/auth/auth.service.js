"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = login;
exports.refreshSession = refreshSession;
exports.revokeRefreshToken = revokeRefreshToken;
exports.registerCustomer = registerCustomer;
exports.getUserById = getUserById;
exports.updateCustomerProfile = updateCustomerProfile;
exports.changeCustomerPassword = changeCustomerPassword;
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const mongoose_1 = __importDefault(require("mongoose"));
const ApiError_1 = require("../../utils/ApiError");
const cookies_1 = require("../../utils/cookies");
const jwt_1 = require("../../utils/jwt");
const password_1 = require("../../utils/password");
const tenant_model_1 = require("../tenants/tenant.model");
const user_model_1 = require("../users/user.model");
const refresh_token_model_1 = require("./refresh-token.model");
const customer_contact_service_1 = require("../customers/customer-contact.service");
const socket_1 = require("../../config/socket");
async function findTenantByIdentifier(identifier) {
    const normalized = identifier.trim();
    if (mongoose_1.default.Types.ObjectId.isValid(normalized)) {
        return tenant_model_1.Tenant.findOne({
            $or: [{ _id: normalized }, { slug: normalized.toLowerCase() }],
        });
    }
    return tenant_model_1.Tenant.findOne({ slug: normalized.toLowerCase() });
}
function formatUserPayload(user) {
    return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId ? user.tenantId.toString() : null,
        ...(user.status ? { status: user.status } : {}),
        isActive: user.isActive,
    };
}
async function createTokenPair(user, existingFamilyId) {
    const userId = user._id.toString();
    const tenantIdStr = user.tenantId ? user.tenantId.toString() : null;
    const familyId = existingFamilyId || crypto_1.default.randomBytes(16).toString('hex');
    const accessToken = (0, jwt_1.signAccessToken)({
        userId,
        role: user.role,
        tenantId: tenantIdStr,
    });
    const refreshToken = (0, jwt_1.signRefreshToken)({
        userId,
        role: user.role,
        tenantId: tenantIdStr,
        familyId,
    });
    const refreshTokenHash = (0, jwt_1.hashToken)(refreshToken);
    await refresh_token_model_1.RefreshToken.create({
        userId: user._id,
        tenantId: user.tenantId ?? null,
        tokenHash: refreshTokenHash,
        familyId,
        expiresAt: new Date(Date.now() + cookies_1.REFRESH_COOKIE_MAX_AGE_MS),
        revokedAt: null,
        replacedByTokenHash: null,
    });
    return { accessToken, refreshToken, refreshTokenHash, familyId };
}
async function login(input) {
    const normalizedEmail = input.email.trim().toLowerCase();
    let candidates = [];
    if (input.tenantIdentifier) {
        const tenant = await findTenantByIdentifier(input.tenantIdentifier);
        if (!tenant || !tenant.isActive) {
            throw new ApiError_1.ApiError('Invalid email or password', 401);
        }
        candidates = await user_model_1.User.find({
            email: normalizedEmail,
            tenantId: tenant._id,
        }).select('+password');
    }
    else {
        candidates = await user_model_1.User.find({ email: normalizedEmail }).select('+password');
    }
    if (!candidates.length) {
        throw new ApiError_1.ApiError('Invalid email or password', 401);
    }
    const passwordMatches = [];
    for (const candidate of candidates) {
        const isValid = await (0, password_1.comparePassword)(input.password, candidate.password);
        if (isValid) {
            passwordMatches.push(candidate);
        }
    }
    if (passwordMatches.length === 0) {
        throw new ApiError_1.ApiError('Invalid email or password', 401);
    }
    if (passwordMatches.length > 1) {
        throw new ApiError_1.ApiError('Multiple accounts found with this email across tenants. Please provide your company identifier.', 400);
    }
    const user = passwordMatches[0];
    if (!user.isActive) {
        throw new ApiError_1.ApiError('Your account has been deactivated', 403);
    }
    if (user.role !== user_model_1.UserRole.SUPER_ADMIN) {
        const tenant = await tenant_model_1.Tenant.findById(user.tenantId);
        if (!tenant || !tenant.isActive) {
            throw new ApiError_1.ApiError('Your organization account is inactive', 403);
        }
    }
    const { accessToken, refreshToken } = await createTokenPair(user);
    return {
        accessToken,
        refreshToken,
        user: formatUserPayload(user),
    };
}
async function refreshSession(rawRefreshToken) {
    let decoded;
    try {
        decoded = (0, jwt_1.verifyRefreshToken)(rawRefreshToken);
    }
    catch (error) {
        if (error instanceof jsonwebtoken_1.default.TokenExpiredError) {
            throw new ApiError_1.ApiError('Refresh token expired', 401);
        }
        if (error instanceof jsonwebtoken_1.default.JsonWebTokenError) {
            throw new ApiError_1.ApiError('Invalid refresh token', 401);
        }
        throw error;
    }
    const tokenHash = (0, jwt_1.hashToken)(rawRefreshToken);
    const storedToken = await refresh_token_model_1.RefreshToken.findOne({ tokenHash });
    if (!storedToken) {
        throw new ApiError_1.ApiError('Invalid refresh token', 401);
    }
    // Reuse detection: if an already-revoked refresh token is presented, revoke the entire family
    if (storedToken.revokedAt) {
        await refresh_token_model_1.RefreshToken.updateMany({ familyId: storedToken.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
        throw new ApiError_1.ApiError('Refresh token reuse detected. Please sign in again.', 401);
    }
    if (storedToken.expiresAt <= new Date()) {
        storedToken.revokedAt = new Date();
        await storedToken.save();
        throw new ApiError_1.ApiError('Refresh token expired', 401);
    }
    const user = await user_model_1.User.findById(decoded.userId);
    if (!user) {
        storedToken.revokedAt = new Date();
        await storedToken.save();
        throw new ApiError_1.ApiError('User account no longer exists', 401);
    }
    if (!user.isActive) {
        await refresh_token_model_1.RefreshToken.updateMany({ familyId: storedToken.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
        throw new ApiError_1.ApiError('Your account has been deactivated', 403);
    }
    if (user.role !== user_model_1.UserRole.SUPER_ADMIN) {
        const tenant = await tenant_model_1.Tenant.findById(user.tenantId);
        if (!tenant || !tenant.isActive) {
            await refresh_token_model_1.RefreshToken.updateMany({ familyId: storedToken.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
            throw new ApiError_1.ApiError('Your organization account is inactive', 403);
        }
    }
    const { accessToken, refreshToken, refreshTokenHash } = await createTokenPair(user, storedToken.familyId);
    storedToken.revokedAt = new Date();
    storedToken.replacedByTokenHash = refreshTokenHash;
    await storedToken.save();
    return {
        accessToken,
        refreshToken,
        user: formatUserPayload(user),
    };
}
async function revokeRefreshToken(rawRefreshToken) {
    if (!rawRefreshToken) {
        return;
    }
    const tokenHash = (0, jwt_1.hashToken)(rawRefreshToken);
    await refresh_token_model_1.RefreshToken.updateOne({ tokenHash, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
async function registerCustomer(input) {
    const normalizedName = input.name.trim();
    const normalizedEmail = input.email.trim().toLowerCase();
    const emailDomain = normalizedEmail.split('@')[1];
    let tenant;
    if (input.tenantIdentifier) {
        tenant = await findTenantByIdentifier(input.tenantIdentifier);
    }
    else {
        tenant = await tenant_model_1.Tenant.findOne({ domain: emailDomain, isActive: true });
        if (!tenant) {
            const defaultTenantSlug = (process.env.SEED_TENANT_SLUG || 'bitmax').trim().toLowerCase();
            tenant = await tenant_model_1.Tenant.findOne({ slug: defaultTenantSlug, isActive: true });
        }
    }
    if (!tenant) {
        throw new ApiError_1.ApiError(
            input.tenantIdentifier
                ? 'Invalid tenant identifier'
                : 'Customer registration is unavailable right now. Please try again later.',
            400,
        );
    }
    if (!tenant.isActive) {
        throw new ApiError_1.ApiError('Tenant is not active', 400);
    }
    const existingCustomer = await user_model_1.User.findOne({
        email: normalizedEmail,
        tenantId: tenant._id,
    });
    if (existingCustomer) {
        throw new ApiError_1.ApiError('An account with this email already exists for this company', 409);
    }
    const hashedPassword = await (0, password_1.hashPassword)(input.password);
    const customer = await user_model_1.User.create({
        name: normalizedName,
        email: normalizedEmail,
        password: hashedPassword,
        role: user_model_1.UserRole.CUSTOMER,
        tenantId: tenant._id,
        isActive: true,
    });
    await (0, customer_contact_service_1.syncCustomerContact)(customer);
    (0, socket_1.emitWorkspaceEvent)(tenant._id, 'tenant:data-updated', {
        kind: 'customer_created',
        userId: customer._id.toString(),
    });
    return formatUserPayload(customer);
}
async function getUserById(userId) {
    const user = await user_model_1.User.findById(userId);
    if (!user) {
        throw new ApiError_1.ApiError('User not found', 404);
    }
    if (!user.isActive) {
        throw new ApiError_1.ApiError('Your account has been deactivated', 403);
    }
    return formatUserPayload(user);
}

async function updateCustomerProfile(userId, tenantId, input) {
    const customer = await user_model_1.User.findOne({
        _id: userId,
        tenantId,
        role: user_model_1.UserRole.CUSTOMER,
        isActive: true,
    });
    if (!customer) {
        throw new ApiError_1.ApiError('Customer account not found', 404);
    }
    customer.name = input.name.trim();
    await customer.save();
    await (0, customer_contact_service_1.syncCustomerContact)(customer);
    (0, socket_1.emitWorkspaceEvent)(customer.tenantId, 'tenant:data-updated', {
        kind: 'customer_profile_updated',
        userId: customer._id.toString(),
    });
    return formatUserPayload(customer);
}

async function changeCustomerPassword(userId, tenantId, input) {
    const customer = await user_model_1.User.findOne({
        _id: userId,
        tenantId,
        role: user_model_1.UserRole.CUSTOMER,
        isActive: true,
    }).select('+password');
    if (!customer) {
        throw new ApiError_1.ApiError('Customer account not found', 404);
    }
    const currentPasswordMatches = await (0, password_1.comparePassword)(
        input.currentPassword,
        customer.password,
    );
    if (!currentPasswordMatches) {
        throw new ApiError_1.ApiError('Current password is incorrect', 400);
    }
    if (await (0, password_1.comparePassword)(input.newPassword, customer.password)) {
        throw new ApiError_1.ApiError('New password must be different from the current password', 400);
    }
    customer.password = await (0, password_1.hashPassword)(input.newPassword);
    await customer.save();
    return { success: true };
}
//# sourceMappingURL=auth.service.js.map