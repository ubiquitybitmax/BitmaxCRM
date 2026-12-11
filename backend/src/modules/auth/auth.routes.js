"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../../middleware/auth.middleware");
const role_middleware_1 = require("../../middleware/role.middleware");
const tenant_middleware_1 = require("../../middleware/tenant.middleware");
const rate_limit_middleware_1 = require("../../middleware/rate-limit.middleware");
const auth_controller_1 = require("./auth.controller");
const auth_validation_1 = require("./auth.validation");
const router = (0, express_1.Router)();
router.post('/login', rate_limit_middleware_1.loginRateLimiter, auth_validation_1.validateLogin, auth_controller_1.loginController);
router.post('/refresh', auth_controller_1.refreshController);
router.post('/customer/register', auth_validation_1.validateCustomerRegistration, auth_controller_1.registerCustomerController);
router.get('/me', auth_middleware_1.authenticate, auth_controller_1.getMeController);
router.patch('/profile', auth_middleware_1.authenticate, (0, role_middleware_1.authorize)('customer'), tenant_middleware_1.enforceTenantIsolation, auth_validation_1.validateCustomerProfile, auth_controller_1.updateCustomerProfileController);
router.patch('/profile/password', auth_middleware_1.authenticate, (0, role_middleware_1.authorize)('customer'), tenant_middleware_1.enforceTenantIsolation, rate_limit_middleware_1.apiRateLimiter, auth_validation_1.validateCustomerPassword, auth_controller_1.changeCustomerPasswordController);
router.post('/logout', auth_controller_1.logoutController);
exports.default = router;
//# sourceMappingURL=auth.routes.js.map