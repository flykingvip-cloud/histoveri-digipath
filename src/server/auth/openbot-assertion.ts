import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { OpenBotAssertion, OpenBotRole } from '../../shared/types.ts';

// Ephemeral in-memory fallback when OPENBOT_ASSERTION_SECRET is unset in dev/preview.
// Never hardcoded, never persisted to disk, never exposed to browser clients.
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const envSecret = process.env.OPENBOT_ASSERTION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_FALLBACK_SECRET;
}

export function signOpenBotAssertion(payload: OpenBotAssertion): string {
  const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(bodyB64)
    .digest('base64url');
  return `${bodyB64}.${sig}`;
}

export function signHmacBody(rawBody: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(rawBody)
    .digest('hex');
}

export function verifyHmacBody(rawBody: string, signatureHex: string | undefined): boolean {
  if (!signatureHex || !/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = signHmacBody(rawBody);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signatureHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface TileTicketPayload {
  tenantId: string;
  principalId: string;
  slideId: string;
  iat: number;
  exp: number;
}

export function signTileToken(payload: TileTicketPayload): string {
  const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`tile:${bodyB64}`)
    .digest('base64url');
  return `${bodyB64}.${sig}`;
}

export function verifyTileToken(
  token: string | undefined,
  expectedSlideId: string,
): { ok: true; payload: TileTicketPayload } | { ok: false; code: number; error: string } {
  if (!token || typeof token !== 'string') {
    return { ok: false, code: 401, error: 'Missing tile_token' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, code: 401, error: 'Malformed tile_token' };
  }
  const [bodyB64, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`tile:${bodyB64}`)
    .digest('base64url');
  const bufProvided = Buffer.from(providedSig, 'utf8');
  const bufExpected = Buffer.from(expectedSig, 'utf8');
  if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return { ok: false, code: 401, error: 'Invalid tile_token HMAC signature' };
  }

  let parsed: TileTicketPayload;
  try {
    parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8')) as TileTicketPayload;
  } catch {
    return { ok: false, code: 401, error: 'Corrupted tile_token payload' };
  }

  if (!parsed.tenantId || !parsed.principalId || !parsed.slideId || typeof parsed.exp !== 'number') {
    return { ok: false, code: 401, error: 'Incomplete tile_token claims' };
  }
  if (parsed.exp < Math.floor(Date.now() / 1000)) {
    return { ok: false, code: 401, error: 'tile_token has expired' };
  }
  if (parsed.slideId !== expectedSlideId) {
    return { ok: false, code: 403, error: 'tile_token slideId mismatch' };
  }
  return { ok: true, payload: parsed };
}

export function verifyOpenBotAssertion(
  headerValue: string | undefined,
): { ok: true; assertion: OpenBotAssertion } | { ok: false; code: number; error: string } {
  if (!headerValue || typeof headerValue !== 'string') {
    return { ok: false, code: 401, error: 'Missing X-OpenBot-Assertion header' };
  }
  const parts = headerValue.split('.');
  if (parts.length !== 2) {
    return { ok: false, code: 401, error: 'Malformed X-OpenBot-Assertion format' };
  }
  const [bodyB64, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(bodyB64)
    .digest('base64url');

  const bufProvided = Buffer.from(providedSig, 'utf8');
  const bufExpected = Buffer.from(expectedSig, 'utf8');
  if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return { ok: false, code: 401, error: 'Invalid HMAC-SHA256 signature on X-OpenBot-Assertion' };
  }

  let parsed: OpenBotAssertion;
  try {
    parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8')) as OpenBotAssertion;
  } catch {
    return { ok: false, code: 401, error: 'Corrupted assertion payload' };
  }

  if (
    !parsed.tenantId ||
    !parsed.principalId ||
    !Array.isArray(parsed.roles) ||
    parsed.roles.length === 0 ||
    typeof parsed.exp !== 'number'
  ) {
    return { ok: false, code: 401, error: 'Incomplete assertion identity claims' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (parsed.exp < nowSec) {
    return { ok: false, code: 401, error: 'X-OpenBot-Assertion has expired' };
  }

  if (parsed.appAccessEnabled === false) {
    return { ok: false, code: 403, error: 'Principal appAccessEnabled is false (disabled by OpenBot directory)' };
  }

  return { ok: true, assertion: parsed };
}

export interface AuthenticatedRequest extends Request {
  openbot?: OpenBotAssertion;
}

export function requireOpenBotAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ') || authHeader.slice(7).trim().length < 8) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Missing or invalid Authorization: Bearer token',
    });
    return;
  }

  const assertionHeader = req.header('x-openbot-assertion');
  const verified = verifyOpenBotAssertion(assertionHeader);
  if (!verified.ok) {
    res.status(verified.code).json({
      error: verified.code === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
      message: verified.error,
    });
    return;
  }

  // Cross-tenant isolation check: inspect query and JSON body recursively for tenantId
  const claimedTenantId =
    (typeof req.query.tenantId === 'string' && req.query.tenantId) ||
    (req.body && typeof req.body === 'object' && typeof req.body.tenantId === 'string' && req.body.tenantId) ||
    (req.body?.params?.arguments &&
      typeof req.body.params.arguments.tenantId === 'string' &&
      req.body.params.arguments.tenantId) ||
    null;

  if (claimedTenantId && claimedTenantId !== verified.assertion.tenantId) {
    res.status(403).json({
      error: 'FORBIDDEN_CROSS_TENANT',
      message: `Cross-tenant access denied: payload tenantId (${claimedTenantId}) mismatches signed assertion (${verified.assertion.tenantId})`,
    });
    return;
  }

  req.openbot = verified.assertion;
  next();
}

export type ToolAccessKind = 'read' | 'write' | 'write_gate';

export interface SoDCheckResult {
  allowed: boolean;
  reason?: string;
}

const EXTERNAL_SPONSOR_ALLOWED_TOOLS = new Set<string>(['get_workflow_state']);

export function checkToolSoD(
  roles: OpenBotRole[],
  toolName: string,
  access: ToolAccessKind,
  args: Record<string, unknown>,
  hasActiveSafetyRedline: boolean,
): SoDCheckResult {
  const isQaOnly = roles.every((r) => r === 'QA_AUDITOR');
  const isExternal = roles.includes('EXTERNAL_SPONSOR');
  const isBotOnly = roles.every((r) => r === 'BOT_WORKER');

  // 1. QA_AUDITOR: strictly read-only Separation of Duties
  if (isQaOnly && access !== 'read') {
    return {
      allowed: false,
      reason: `SoD violation (403): QA_AUDITOR is strictly read-only and blocked from write tool '${toolName}'.`,
    };
  }

  // 2. EXTERNAL_SPONSOR: blocked from all internal review, evidence, unblinded comparison, write, and feedback tools
  if (isExternal && !EXTERNAL_SPONSOR_ALLOWED_TOOLS.has(toolName)) {
    return {
      allowed: false,
      reason: `SoD violation (403): EXTERNAL_SPONSOR may only access released report pointers; tool '${toolName}' is blocked.`,
    };
  }

  // 3. BOT_WORKER: hard-blocked from human signoff / safety redline adjudication / LOCK_SIGN
  if (isBotOnly && toolName === 'submit_human_gate_decision') {
    const decisionAction = String(args.actionType ?? '');
    if (decisionAction === 'LOCK_SIGN' || hasActiveSafetyRedline || decisionAction === 'ADJUDICATE_OVERRIDE') {
      return {
        allowed: false,
        reason:
          'Hard Guardrail (403): BOT_WORKER is strictly prohibited from executing LOCK_SIGN or signing off safety redline flags (necrosis/thrombus/uncovered strut/EEL penetration/lymph node particles/discordance >=2). Human pathologist signature required.',
      };
    }
  }

  if (isBotOnly && toolName === 'relay_human_assistant_feedback') {
    return {
      allowed: false,
      reason: 'SoD violation (403): Only human pathologists/adjudicators or tenant admins may authorize feedback relay.',
    };
  }

  return { allowed: true };
}
