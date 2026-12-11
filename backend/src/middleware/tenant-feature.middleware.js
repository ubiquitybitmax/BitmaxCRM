"use strict";

const { Tenant, DEFAULT_TENANT_FEATURES } = require("../modules/tenants/tenant.model");
const { ApiError } = require("../utils/ApiError");

const TENANT_FEATURES = Object.keys(DEFAULT_TENANT_FEATURES);

async function assertTenantFeatureEnabled(tenantId, feature) {
  if (!TENANT_FEATURES.includes(feature)) {
    throw new Error(`Unknown tenant feature: ${feature}`);
  }
  const tenant = await Tenant.findById(tenantId).select("isActive features");
  if (!tenant || !tenant.isActive) {
    throw new ApiError("This company is suspended or unavailable", 403);
  }
  if (tenant.features?.[feature] === false) {
    throw new ApiError("This feature is disabled for this company", 403);
  }
  const configuredFeatures = typeof tenant.features?.toObject === "function"
    ? tenant.features.toObject()
    : tenant.features || {};
  return { ...DEFAULT_TENANT_FEATURES, ...configuredFeatures };
}

function requireTenantFeature(feature) {
  if (!TENANT_FEATURES.includes(feature)) {
    throw new Error(`Unknown tenant feature: ${feature}`);
  }
  return async (req, _res, next) => {
    if (req.role === "super_admin") {
      next();
      return;
    }
    try {
      if (!req.tenantId) {
        throw new ApiError("Tenant context missing for authenticated user", 403);
      }
      const features = await assertTenantFeatureEnabled(req.tenantId, feature);
      req.tenantFeatures = { ...req.tenantFeatures, ...features };
      next();
    } catch (error) {
      next(error);
    }
  };
}

exports.requireTenantFeature = requireTenantFeature;
exports.assertTenantFeatureEnabled = assertTenantFeatureEnabled;
