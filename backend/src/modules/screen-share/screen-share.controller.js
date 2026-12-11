"use strict";

const {
  emitCustomerEvent,
  emitScreenShareEvent,
  scheduleScreenShareExpiry,
} = require("../../config/socket");
const screenShareService = require("./screen-share.service");

function requestUser(req) {
  return {
    userId: req.userId,
    role: req.role,
    tenantId: req.tenantId,
  };
}

async function requestScreenShare(req, res) {
  const result = await screenShareService.createRequest(requestUser(req), req.params.id);
  scheduleScreenShareExpiry(result.session);
  emitCustomerEvent(
    result.session.customerId,
    "screen-share:requested",
    result.session,
  );
  res.status(201).json({ success: true, ...result });
}

async function getCurrentSession(req, res) {
  const result = await screenShareService.getCurrentSession(requestUser(req), req.params.id);
  res.status(200).json({ success: true, ...result });
}

async function respondToConsent(req, res) {
  const result = await screenShareService.respondToConsent(
    requestUser(req),
    req.params.id,
    req.body.decision,
  );
  emitScreenShareEvent(req.params.id, "screen-share:consent", result.session);
  res.status(200).json({ success: true, ...result });
}

async function recordPermission(req, res) {
  const result = await screenShareService.recordPermission(
    requestUser(req),
    req.params.id,
    req.body.granted,
  );
  emitScreenShareEvent(
    req.params.id,
    req.body.granted ? "screen-share:consent" : "screen-share:error",
    req.body.granted ? result.session : { ...result.session, code: "permission_denied" },
  );
  res.status(200).json({ success: true, ...result });
}

async function recordFailure(req, res) {
  const result = await screenShareService.recordFailure(
    requestUser(req),
    req.params.id,
    req.body.code,
  );
  emitScreenShareEvent(req.params.id, "screen-share:error", {
    ...result.session,
    code: req.body.code,
  });
  res.status(200).json({ success: true, ...result });
}

async function endSession(req, res) {
  const result = await screenShareService.endSession(
    requestUser(req),
    req.params.id,
    req.body.reason,
  );
  emitScreenShareEvent(req.params.id, "screen-share:ended", result.session);
  res.status(200).json({ success: true, ...result });
}

async function getSession(req, res) {
  const result = await screenShareService.getSession(requestUser(req), req.params.id);
  res.status(200).json({ success: true, ...result });
}

exports.requestScreenShare = requestScreenShare;
exports.getCurrentSession = getCurrentSession;
exports.respondToConsent = respondToConsent;
exports.recordPermission = recordPermission;
exports.recordFailure = recordFailure;
exports.endSession = endSession;
exports.getSession = getSession;
