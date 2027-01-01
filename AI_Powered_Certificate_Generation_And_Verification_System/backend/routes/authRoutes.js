// Auth routes: register, login, logout, logout-all, refresh, me, sessions,
// verify-email, forgot-password, reset-password, change-password, orgs,
// memberships, invitations.

const express = require('express');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const dns = require('dns').promises;

const {
  signAccessToken, generateRefreshToken, verifyRefreshToken,
  sha256, randomTokenUrl64, ACCESS_TTL, REFRESH_TTL
} = require('../utils/tokens');
const { hashPassword, verifyPassword, needsRehash, validatePasswordStrength } = require('../utils/passwords');
const { sendVerificationEmail, sendPasswordResetEmail, sendInviteEmail, HAS_KEY } = require('../utils/emailService');
const { logAudit } = require('../utils/audit');
const { workLimit } = require('../services/workload');
const { ROLE_PERMISSIONS, permissionsForMembership } = require('../utils/rbac');

function nowIso() { return new Date().toISOString(); }
function inSecondsFromNow(seconds) { return new Date(Date.now() + seconds * 1000); }

function hashOtp(email, code) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not configured');
  return crypto.createHmac('sha256', secret).update(`${email}:${code}`).digest('hex');
}

function verifyOtpHash(expectedHex, providedHex) {
  if (typeof expectedHex !== 'string' || typeof providedHex !== 'string') return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(providedHex, 'hex');
  return expectedBuf.length > 0 && expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
}

// Brute-force lockout policy
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function cookieOptions() {
  const secure = String(process.env.COOKIE_SECURE || 'true') === 'true';
  const sameSite = process.env.COOKIE_SAMESITE || 'none';
  return { httpOnly: true, secure, sameSite, path: '/' };
}

function setAuthCookies(res, accessToken, refreshToken) {
  // const base = cookieOptions();
  // res.cookie('access_token', accessToken, { ...base, maxAge: ACCESS_TTL * 1000 });
  // res.cookie('refresh_token', refreshToken, { ...base, maxAge: REFRESH_TTL * 1000, path: '/api/auth' });
}

function clearAuthCookies(res) {
  // const base = cookieOptions();
  // res.clearCookie('access_token', base);
  // res.clearCookie('refresh_token', { ...base, path: '/api/auth' });
}

function sanitizeUser(u) {
  if (!u) return null;
  const { password_hash, _id, ...rest } = u;
  return rest;
}

const { getDB } = require('../config/db');
const mw = require('../middleware/authMiddleware');
  const router = express.Router();


  // Brute force helpers
  async function checkLockout(identifier) {
    const rec = await getDB().collection('login_attempts').findOne({ identifier });
    if (rec?.locked_until && new Date(rec.locked_until) > new Date()) {
      const minutesLeft = Math.ceil((new Date(rec.locked_until) - Date.now()) / 60000);
      return { locked: true, minutes: minutesLeft, hasRecord: true };
    }
    return { locked: false, hasRecord: Boolean(rec) };
  }
  async function recordFailedAttempt(identifier) {
    const now = new Date();
    const rec = await getDB().collection('login_attempts').findOne({ identifier });
    const attempts = (rec?.attempts || 0) + 1;
    const patch = { attempts, last_attempt: now };
    if (attempts >= MAX_ATTEMPTS) patch.locked_until = new Date(now.getTime() + LOCK_MINUTES * 60000);
    await getDB().collection('login_attempts').updateOne(
      { identifier }, { $set: patch }, { upsert: true }
    );
    return attempts;
  }
  async function clearAttempts(identifier) {
    await getDB().collection('login_attempts').deleteOne({ identifier });
  }

  // -------- Rate limiters --------
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many login attempts. Try again later.' }
  });
  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many registrations from this IP.' }
  });
  const forgotLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many password reset requests.' }
  });
  const otpLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many OTP requests from this IP.' }
  });
  const resetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, max: 15, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many password reset attempts. Try again later.' }
  });
  const verifyEmailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many verification attempts. Try again later.' }
  });
  const inviteLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many invitation requests. Try again later.' }
  });
  const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  // ================= SEND REGISTRATION OTP =================
  router.post('/send-registration-otp', otpLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const name = String(req.body?.name || '').trim().replace(/[<>]/g, '');
      if (!email || !name) return res.status(400).json({ error: 'Email and name are required' });
      
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) return res.status(400).json({ error: 'Invalid email format' });

      const existingUser = await getDB().collection('users').findOne({ email });
      if (existingUser) return res.status(400).json({ error: 'Email already registered' });

      // Enforce per-email resend cooldown (60 seconds)
      const existingOtp = await getDB().collection('registration_otps').findOne({ email });
      if (existingOtp?.last_sent_at && (Date.now() - new Date(existingOtp.last_sent_at).getTime()) < 60000) {
        return res.status(429).json({ error: 'Please wait 60 seconds before requesting a new verification code.' });
      }

      const rawCode = crypto.randomInt(100000, 1000000).toString();
      const expiresAt = inSecondsFromNow(600); // 10 minutes expiry

      let emailResult = null;
      try {
        emailResult = await sendVerificationEmail({ email, name, id: `reg-${Date.now()}` }, rawCode);
      } catch (e) {
        console.error('Failed to send OTP email', e);
      }

      if (!emailResult?.delivered) {
        // Only log OTP to server console in local development when no email provider is configured
        if (process.env.NODE_ENV === 'development' && !HAS_KEY()) {
          console.log(`[DEV ONLY] Registration OTP for ${email}: ${rawCode}`);
        } else {
          return res.status(502).json({ error: 'Failed to send verification email. Please try again.' });
        }
      }

      // Store HMAC-SHA256 hash and reset attempt counter
      await getDB().collection('registration_otps').updateOne(
        { email },
        { $set: { code_hash: hashOtp(email, rawCode), expires_at: expiresAt, attempts: 0, last_sent_at: new Date() } },
        { upsert: true }
      );

      res.json({ message: 'OTP sent successfully' });
    } catch (err) {
      res.status(500).json({ error: 'Unable to send verification code. Please try again.' });
    }
  });

  // ================= REGISTER =================
  router.post('/register', registerLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const name = String(req.body?.name || '').trim().replace(/[<>]/g, '');
      const orgNameInput = String(req.body?.organizationName || '').trim().replace(/[<>]/g, '');
      const code = String(req.body?.code || '').trim();

      if (!email || !password || !name || !code) {
        return res.status(400).json({ error: 'Email, password, name, and verification code are required' });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ error: 'Invalid email format' });
      }

      const strengthErr = validatePasswordStrength(password);
      if (strengthErr) {
        return res.status(400).json({ error: strengthErr });
      }

      const existingUser = await getDB().collection('users').findOne({ email });
      if (existingUser) {
        return res.status(400).json({ error: 'Email already registered' });
      }
      
      // Verify OTP
      const otpRecord = await getDB().collection('registration_otps').findOne({ email });
      if (!otpRecord) {
        return res.status(400).json({ error: 'Verification code expired or not found. Please request a new one.' });
      }
      if (new Date(otpRecord.expires_at) < new Date()) {
        await getDB().collection('registration_otps').deleteOne({ email });
        return res.status(400).json({ error: 'Verification code expired' });
      }

      const isValidOtp = verifyOtpHash(otpRecord.code_hash, hashOtp(email, code));
      if (!isValidOtp) {
        const updated = await getDB().collection('registration_otps').findOneAndUpdate(
          { email },
          { $inc: { attempts: 1 } },
          { returnDocument: 'after' }
        );
        const attempts = updated?.attempts ?? updated?.value?.attempts ?? 0;
        if (attempts >= 5) {
          await getDB().collection('registration_otps').deleteOne({ email });
          return res.status(429).json({ error: 'Too many invalid attempts. Please request a new verification code.' });
        }
        return res.status(400).json({ error: 'Invalid verification code' });
      }

      // Atomically consume the OTP so it cannot be replayed in concurrent requests
      const consumed = await getDB().collection('registration_otps').deleteOne({ email, code_hash: otpRecord.code_hash });
      if (consumed.deletedCount !== 1) {
        return res.status(400).json({ error: 'Verification code already used or expired.' });
      }

      const userCount = await getDB().collection('users').countDocuments({});
      const isFirstUser = userCount === 0;

      const passwordHash = await hashPassword(password);
      const userId = uuidv4();
      const orgId = uuidv4();

      const newUser = {
        id: userId,
        name,
        email,
        password_hash: passwordHash,
        email_verified: true,
        status: 'active',
        current_org_id: orgId,
        created_at: nowIso(),
        updated_at: nowIso()
      };

      const newOrg = {
        id: orgId,
        name: orgNameInput || (isFirstUser ? 'Main Workspace' : `${name}'s Workspace`),
        slug: (orgNameInput || (isFirstUser ? 'main-workspace' : name)).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString(36),
        created_at: nowIso()
      };

      const newMembership = {
        user_id: userId,
        organization_id: orgId,
        role: 'super_admin',
        status: 'active',
        created_at: nowIso(),
        updated_at: nowIso()
      };

      const sessionId = uuidv4();
      const { token: refresh, jti } = generateRefreshToken(newUser, sessionId);
      const sessionDoc = {
        id: sessionId, user_id: userId, jti, token_hash: sha256(refresh),
        ip: req.ip, user_agent: req.headers['user-agent'] || '',
        created_at: nowIso(), last_used_at: nowIso(),
        expires_at: inSecondsFromNow(REFRESH_TOKEN_TTL_ENV()),
        revoked_at: null, rotated_from: null
      };

      // Insert user first so duplicate-email races fail before creating orphan records.
      await getDB().collection('users').insertOne(newUser);
      await Promise.all([
        getDB().collection('organizations').insertOne(newOrg),
        getDB().collection('organization_memberships').insertOne(newMembership),
        getDB().collection('sessions').insertOne(sessionDoc)
      ]);
      const access = signAccessToken(newUser, newMembership, sessionId);
      setAuthCookies(res, access, refresh);

      void logAudit(getDB(), { action: 'AUTH_REGISTER', user_id: userId, organization_id: orgId, ip: req.ip });

      const membershipPayload = {
        ...newMembership,
        permissions: permissionsForMembership(newMembership)
      };
      const responsePayload = {
        message: 'Registration successful',
        user: sanitizeUser(newUser),
        organization: newOrg,
        membership: membershipPayload,
        memberships: [{ ...membershipPayload, organization: newOrg }],
        access_token: access,
        refresh_token: refresh
      };

      res.status(200).json(responsePayload);
    } catch (err) {
      console.error('registration error', err);
      res.status(500).json({ error: err.message });
    }
  });

  function REFRESH_TOKEN_TTL_ENV() {
    return parseInt(process.env.REFRESH_TOKEN_TTL || '604800', 10);
  }

  // ================= LOGIN =================
  router.post('/login', loginLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const orgNameInput = String(req.body?.organizationName || '').trim();
      if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
      if (orgNameInput.length > 120) return res.status(400).json({ error: 'Organization name is too long' });

      const db = getDB();
      const identifier = `${req.ip}:${email}`;
      const [lock, user] = await Promise.all([
        checkLockout(identifier),
        db.collection('users').findOne({ email })
      ]);
      if (lock.locked) {
        void logAudit(db, { action: 'AUTH_LOGIN_LOCKED', email, ip: req.ip });
        return res.status(429).json({ error: `Account locked for ${lock.minutes} more minute(s)` });
      }

      if (!user || user.status === 'suspended') {
        await recordFailedAttempt(identifier);
        void logAudit(db, { action: 'AUTH_LOGIN_FAIL', email, ip: req.ip, reason: 'not_found_or_suspended' });
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      const ok = await verifyPassword(password, user.password_hash);
      if (!ok) {
        const attempts = await recordFailedAttempt(identifier);
        void logAudit(db, { action: 'AUTH_LOGIN_FAIL', email, user_id: user.id, ip: req.ip, attempts });
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // Transparently downgrade legacy higher-cost bcrypt hashes in the background (guarded against concurrent password changes).
      if (needsRehash(user.password_hash)) {
        const previousHash = user.password_hash;
        hashPassword(password)
          .then((upgradedHash) =>
            db.collection('users').updateOne(
              { id: user.id, password_hash: previousHash },
              { $set: { password_hash: upgradedHash, updated_at: nowIso() } }
            )
          )
          .catch(() => {});
      }

      const sessionId = uuidv4();
      const { token: refresh, jti } = generateRefreshToken(user, sessionId);
      const sessionDoc = {
        id: sessionId, user_id: user.id, jti, token_hash: sha256(refresh),
        ip: req.ip, user_agent: req.headers['user-agent'] || '',
        created_at: nowIso(), last_used_at: nowIso(),
        expires_at: inSecondsFromNow(REFRESH_TOKEN_TTL_ENV()),
        revoked_at: null, rotated_from: null
      };

      const clearAttemptsTask = lock.hasRecord ? clearAttempts(identifier) : Promise.resolve();
      let organization = null;
      let rawMemberships = [];

      if (orgNameInput) {
        const targetOrg = await db.collection('organizations').findOne({
          name: { $regex: new RegExp(`^${orgNameInput.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
        });
        if (!targetOrg) {
          await clearAttemptsTask;
          return res.status(401).json({ error: 'Organization not found' });
        }
        const [membershipsList, orgSwitchCheck] = await Promise.all([
          db.collection('organization_memberships').find({ user_id: user.id, status: 'active' }).toArray(),
          clearAttemptsTask
        ]);
        void orgSwitchCheck;
        const targetMembership = membershipsList.find(m => m.organization_id === targetOrg.id);
        if (!targetMembership) {
          return res.status(403).json({ error: `You are not a member of ${targetOrg.name}` });
        }
        rawMemberships = membershipsList;
        organization = targetOrg;
        user.current_org_id = targetOrg.id;
        await Promise.all([
          db.collection('users').updateOne(
            { id: user.id },
            { $set: { current_org_id: targetOrg.id, updated_at: nowIso() } }
          ),
          db.collection('sessions').insertOne(sessionDoc)
        ]);
      } else {
        const [, membershipsList, currentOrg] = await Promise.all([
          clearAttemptsTask,
          db.collection('organization_memberships').find({ user_id: user.id, status: 'active' }).toArray(),
          user.current_org_id ? db.collection('organizations').findOne({ id: user.current_org_id }) : Promise.resolve(null),
          db.collection('sessions').insertOne(sessionDoc)
        ]);
        rawMemberships = membershipsList;
        organization = currentOrg;
      }

      const membership = rawMemberships.find(m => m.organization_id === user.current_org_id) || null;
      const orgMap = new Map();
      if (organization?.id) orgMap.set(organization.id, organization);
      const missingOrgIds = rawMemberships
        .map(m => m.organization_id)
        .filter(id => id && !orgMap.has(id));
      if (missingOrgIds.length > 0) {
        const extraOrgs = await db.collection('organizations').find({ id: { $in: missingOrgIds } }).toArray();
        extraOrgs.forEach(o => orgMap.set(o.id, o));
      }

      const membershipsPayload = rawMemberships.map(m => ({
        ...m,
        organization: orgMap.get(m.organization_id) || null,
        permissions: permissionsForMembership(m)
      }));
      const activeMembershipPayload = membership
        ? { ...membership, organization: orgMap.get(membership.organization_id) || organization, permissions: permissionsForMembership(membership) }
        : null;

      const access = signAccessToken(user, membership, sessionId);
      setAuthCookies(res, access, refresh);

      void logAudit(db, { action: 'AUTH_LOGIN', user_id: user.id, organization_id: user.current_org_id, ip: req.ip });

      res.json({
        user: sanitizeUser(user),
        organization,
        membership: activeMembershipPayload,
        memberships: membershipsPayload,
        access_token: access,
        refresh_token: refresh
      });
    } catch (err) {
      console.error('login error', err);
      res.status(500).json({ error: err.message });
    }
  });

  // ================= REFRESH =================
  router.post('/refresh', async (req, res) => {
    try {
      const raw = req.body?.refresh_token;
      if (!raw) return res.status(401).json({ error: 'No refresh token' });

      let decoded;
      try { decoded = verifyRefreshToken(raw); }
      catch { return res.status(401).json({ error: 'Invalid refresh token' }); }

      // Claim the old refresh session exactly once before issuing its successor.
      const session = await getDB().collection('sessions').findOneAndUpdate({
        id: decoded.sid, user_id: decoded.sub, token_hash: sha256(raw),
        revoked_at: null, expires_at: { $gt: new Date() }
      }, { $set: { revoked_at: nowIso(), revoke_reason: 'rotated', last_used_at: nowIso() } },
      { returnDocument: 'before' });
      if (!session) {
        return res.status(401).json({ error: 'Refresh token invalid, expired, or already used' });
      }

      const user = await getDB().collection('users').findOne({ id: decoded.sub });
      if (!user || user.status === 'suspended') return res.status(401).json({ error: 'User inactive' });

      // Rotate: create a new session and revoke the old one
      const newSessionId = uuidv4();
      const { token: newRefresh, jti } = generateRefreshToken(user, newSessionId);
      await getDB().collection('sessions').insertOne({
        id: newSessionId, user_id: user.id, jti,
        token_hash: sha256(newRefresh),
        ip: req.ip, user_agent: req.headers['user-agent'] || '',
        created_at: nowIso(), last_used_at: nowIso(),
        expires_at: inSecondsFromNow(REFRESH_TOKEN_TTL_ENV()),
        revoked_at: null, rotated_from: session.id
      });
      const membership = await getDB().collection('organization_memberships').findOne({
        user_id: user.id, organization_id: user.current_org_id, status: 'active'
      });
      const access = signAccessToken(user, membership, newSessionId);
      setAuthCookies(res, access, newRefresh);
      res.json({ access_token: access, refresh_token: newRefresh, expires_in: ACCESS_TTL });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ================= LOGOUT =================
  router.post('/logout', mw.authenticateUser({ optional: true }), async (req, res) => {
    try {
      const raw = req.body?.refresh_token;
      if (raw) {
        await getDB().collection('sessions').updateOne(
          { token_hash: sha256(raw), revoked_at: null },
          { $set: { revoked_at: nowIso(), revoke_reason: 'logout' } }
        );
      } else if (req.tokenPayload?.sid && req.user?.id) {
        await getDB().collection('sessions').updateOne(
          { id: req.tokenPayload.sid, user_id: req.user.id, revoked_at: null },
          { $set: { revoked_at: nowIso(), revoke_reason: 'logout' } }
        );
      }
      if (req.user) {
        void logAudit(getDB(), { action: 'AUTH_LOGOUT', user_id: req.user.id, ip: req.ip });
      }
      clearAuthCookies(res);
      res.json({ message: 'Logged out' });
    } catch (err) {
      console.error('logout error', err.message);
      res.status(500).json({ error: 'Unable to log out right now.' });
    }
  });

  // ================= LOGOUT ALL =================
  router.post('/logout-all', mw.authenticateUser(), async (req, res) => {
    try {
      await getDB().collection('sessions').updateMany(
        { user_id: req.user.id, revoked_at: null },
        { $set: { revoked_at: nowIso(), revoke_reason: 'logout_all' } }
      );
      await logAudit(getDB(), { action: 'AUTH_LOGOUT_ALL', user_id: req.user.id, ip: req.ip });
      clearAuthCookies(res);
      res.json({ message: 'All sessions revoked' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ================= ME =================
  router.get('/me', mw.authenticateUser(), asyncHandler(async (req, res) => {
    const memberships = await getDB().collection('organization_memberships').find(
      { user_id: req.user.id, status: 'active' }
    ).toArray();
    const orgIds = memberships.map(m => m.organization_id);
    const orgs = await getDB().collection('organizations').find({ id: { $in: orgIds } }, { projection: { _id: 0 } }).toArray();
    const active = memberships.find(m => m.organization_id === req.user.current_org_id) || memberships[0];
    res.json({
      user: sanitizeUser(req.user),
      memberships: memberships.map(m => ({
        ...m,
        organization: orgs.find(o => o.id === m.organization_id),
        permissions: permissionsForMembership(m)
      })),
      active_membership: active ? {
        ...active,
        organization: orgs.find(o => o.id === active.organization_id),
        permissions: permissionsForMembership(active)
      } : null
    });
  }));

  // ================= SWITCH ORG =================
  router.post('/switch-organization', mw.authenticateUser(), asyncHandler(async (req, res) => {
    const orgId = req.body?.organization_id;
    if (typeof orgId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(orgId)) {
      return res.status(400).json({ error: 'Valid organization_id required' });
    }
    const membership = await getDB().collection('organization_memberships').findOne({
      user_id: req.user.id, organization_id: orgId, status: 'active'
    });
    if (!membership) return res.status(403).json({ error: 'Not a member of this organization' });
    await getDB().collection('users').updateOne(
      { id: req.user.id },
      { $set: { current_org_id: orgId, updated_at: nowIso() } }
    );
    const user = { ...req.user, current_org_id: orgId };
    const access = signAccessToken(user, membership, req.tokenPayload.sid);
    void logAudit(getDB(), { action: 'AUTH_ORG_SWITCH', user_id: req.user.id, organization_id: orgId, ip: req.ip });
    res.json({ access_token: access, organization_id: orgId, membership });
  }));

  // ================= SESSIONS list / revoke =================
  router.get('/sessions', mw.authenticateUser(), asyncHandler(async (req, res) => {
    const sessions = await getDB().collection('sessions').find(
      { user_id: req.user.id },
      { projection: { _id: 0, token_hash: 0, jti: 0 } }
    ).sort({ created_at: -1 }).limit(100).toArray();
    const currentSid = req.tokenPayload?.sid || null;
    res.json(sessions.map(s => ({ ...s, current: Boolean(currentSid && s.id === currentSid) })));
  }));

  router.delete('/sessions/:id', mw.authenticateUser(), asyncHandler(async (req, res) => {
    const result = await getDB().collection('sessions').updateOne(
      { id: req.params.id, user_id: req.user.id, revoked_at: null },
      { $set: { revoked_at: nowIso(), revoke_reason: 'manual' } }
    );
    if (result.matchedCount === 0) return res.status(404).json({ error: 'Session not found' });
    void logAudit(getDB(), { action: 'AUTH_SESSION_REVOKED', user_id: req.user.id, session_id: req.params.id });
    res.json({ message: 'Session revoked' });
  }));

  // ================= EMAIL VERIFICATION =================
  router.post('/verify-email', verifyEmailLimiter, asyncHandler(async (req, res) => {
    const token = String(req.body?.token || '').trim();
    if (!token) return res.status(400).json({ error: 'Token required' });
    const rec = await getDB().collection('email_verification_tokens').findOneAndUpdate(
      { token_hash: sha256(token), used_at: null, expires_at: { $gt: new Date() } },
      { $set: { used_at: nowIso() } },
      { returnDocument: 'before' }
    );
    const tokenDoc = rec?.user_id ? rec : rec?.value;
    if (!tokenDoc) return res.status(400).json({ error: 'Invalid, expired, or already-used token' });

    await getDB().collection('users').updateOne(
      { id: tokenDoc.user_id },
      { $set: { email_verified: true, updated_at: nowIso() } }
    );
    void logAudit(getDB(), { action: 'AUTH_EMAIL_VERIFIED', user_id: tokenDoc.user_id, ip: req.ip });
    res.json({ message: 'Email verified' });
  }));

  router.post('/resend-verification', mw.authenticateUser(), workLimit('auth-email'), asyncHandler(async (req, res) => {
    if (req.user.email_verified) return res.status(400).json({ error: 'Email already verified' });
    const tokens = getDB().collection('email_verification_tokens');
    const recent = await tokens.findOne({ user_id: req.user.id, used_at: null }, { sort: { created_at: -1 } });
    if (recent?.created_at && (Date.now() - new Date(recent.created_at).getTime()) < 60000) {
      return res.status(429).json({ error: 'Please wait 60 seconds before requesting a new verification email.' });
    }
    const rawToken = randomTokenUrl64();
    const { insertedId } = await tokens.insertOne({
      user_id: req.user.id, token_hash: sha256(rawToken),
      expires_at: inSecondsFromNow(60 * 60), used_at: null, created_at: nowIso()
    });
    const emailResult = await sendVerificationEmail(req.user, rawToken);
    if (!emailResult.delivered) {
      await tokens.deleteOne({ _id: insertedId });
      return res.status(502).json({ error: 'Failed to send verification email. Please try again.' });
    }
    res.json({
      message: 'Verification email sent',
      delivered: Boolean(emailResult.delivered)
    });
  }));

  // ================= FORGOT / RESET PASSWORD =================
  router.post('/forgot-password', forgotLimiter, workLimit('auth-email'), async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!HAS_KEY()) return res.status(503).json({ error: 'Password reset email is temporarily unavailable. Please try again later.' });
      const user = await getDB().collection('users').findOne({ email });
      if (user) {
        const rawToken = randomTokenUrl64();
        const tokens = getDB().collection('password_reset_tokens');
        const { insertedId } = await tokens.insertOne({
          user_id: user.id, token_hash: sha256(rawToken),
          expires_at: inSecondsFromNow(60 * 60), used_at: null, created_at: nowIso()
        });
        const emailResult = await sendPasswordResetEmail(user, rawToken);
        if (!emailResult.delivered) await tokens.deleteOne({ _id: insertedId });
        await logAudit(getDB(), { action: 'AUTH_PASSWORD_RESET_REQUESTED', user_id: user.id, delivered: emailResult.delivered, ip: req.ip });
      }
      res.json({ message: 'If that address belongs to an account, check your inbox and spam folder for a reset link. If it does not arrive, try again later.' });
    } catch (err) { next(err); }
  });

  router.post('/reset-password', resetLimiter, async (req, res, next) => {
    try {
      const token = String(req.body?.token || '').trim();
      const newPassword = String(req.body?.new_password || '');
      if (!token) return res.status(400).json({ error: 'Token required' });
      const strengthErr = validatePasswordStrength(newPassword);
      if (strengthErr) return res.status(400).json({ error: strengthErr });

      const rec = await getDB().collection('password_reset_tokens').findOne({
        token_hash: sha256(token), used_at: null
      });
      if (!rec) return res.status(400).json({ error: 'Invalid or already-used token' });
      if (new Date(rec.expires_at) < new Date()) return res.status(400).json({ error: 'Token expired' });

      const passwordHash = await hashPassword(newPassword);
      const claimed = await getDB().collection('password_reset_tokens').updateOne(
        { _id: rec._id, used_at: null, expires_at: { $gt: typeof rec.expires_at === 'string' ? nowIso() : new Date() } },
        { $set: { used_at: nowIso() } }
      );
      if (!claimed.modifiedCount) return res.status(400).json({ error: 'Invalid, expired or already-used token' });
      await getDB().collection('users').updateOne(
        { id: rec.user_id },
        { $set: { password_hash: passwordHash, updated_at: nowIso() } }
      );
      // Revoke all sessions on reset
      await getDB().collection('sessions').updateMany(
        { user_id: rec.user_id, revoked_at: null },
        { $set: { revoked_at: nowIso(), revoke_reason: 'password_reset' } }
      );
      await logAudit(getDB(), { action: 'AUTH_PASSWORD_RESET', user_id: rec.user_id, ip: req.ip });
      res.json({ message: 'Password reset. Please log in again.' });
    } catch (err) { next(err); }
  });

  router.post('/change-password', mw.authenticateUser(), asyncHandler(async (req, res) => {
    const current = String(req.body?.current_password || '');
    const next = String(req.body?.new_password || '');
    const strengthErr = validatePasswordStrength(next);
    if (strengthErr) return res.status(400).json({ error: strengthErr });

    const user = await getDB().collection('users').findOne({ id: req.user.id });
    const ok = await verifyPassword(current, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Current password incorrect' });

    const passwordHash = await hashPassword(next);
    await getDB().collection('users').updateOne({ id: req.user.id }, {
      $set: { password_hash: passwordHash, must_change_password: false, updated_at: nowIso() }
    });
    // Revoke all sessions except the caller's current active session ID.
    const currentSid = req.tokenPayload?.sid || null;
    await getDB().collection('sessions').updateMany(
      currentSid
        ? { user_id: req.user.id, revoked_at: null, id: { $ne: currentSid } }
        : { user_id: req.user.id, revoked_at: null },
      { $set: { revoked_at: nowIso(), revoke_reason: 'password_change' } }
    );
    void logAudit(getDB(), { action: 'AUTH_PASSWORD_CHANGED', user_id: req.user.id, ip: req.ip });
    res.json({ message: 'Password changed' });
  }));

  // ================= ORGANIZATIONS =================
  router.get('/organizations', mw.authenticateUser(), asyncHandler(async (req, res) => {
    const memberships = await getDB().collection('organization_memberships').find({
      user_id: req.user.id, status: 'active'
    }).toArray();
    const orgIds = memberships.map(m => m.organization_id);
    const orgs = await getDB().collection('organizations').find({ id: { $in: orgIds } }, { projection: { _id: 0 } }).toArray();
    res.json(orgs.map(o => {
      const m = memberships.find(x => x.organization_id === o.id);
      return { ...o, role: m?.role, permissions: permissionsForMembership(m) };
    }));
  }));

  // ================= MEMBERS =================
  router.get('/members',
    mw.authenticateUser(),
    mw.resolveOrganization(),
    mw.requirePermission('members.manage'),
    asyncHandler(async (req, res) => {
      const memberships = await getDB().collection('organization_memberships').find({
        organization_id: req.membership.organization_id
      }, { projection: { _id: 0 } }).toArray();
      const userIds = memberships.map(m => m.user_id);
      const users = await getDB().collection('users').find(
        { id: { $in: userIds } },
        { projection: { _id: 0, password_hash: 0 } }
      ).toArray();
      res.json(memberships.map(m => ({
        ...m,
        user: users.find(u => u.id === m.user_id),
        permissions: permissionsForMembership(m)
      })));
    }));

  router.patch('/members/:userId/role',
    mw.authenticateUser(),
    mw.resolveOrganization(),
    mw.requirePermission('members.manage'),
    asyncHandler(async (req, res) => {
      const role = String(req.body?.role || '');
      if (!ROLE_PERMISSIONS[role]) return res.status(400).json({ error: 'Invalid role' });
      if (req.membership.role !== 'super_admin') {
        return res.status(403).json({ error: 'Only super_admin can change roles' });
      }
      // Prevent leaving an organization with zero super_admins
      if (req.params.userId === req.user.id && role !== 'super_admin') {
        const superAdminCount = await getDB().collection('organization_memberships').countDocuments({
          organization_id: req.membership.organization_id, role: 'super_admin', status: 'active'
        });
        if (superAdminCount <= 1) {
          return res.status(400).json({ error: 'Cannot demote the last super_admin of this organization.' });
        }
      }
      const result = await getDB().collection('organization_memberships').updateOne(
        { user_id: req.params.userId, organization_id: req.membership.organization_id },
        { $set: { role, updated_at: nowIso() } }
      );
      if (result.matchedCount === 0) return res.status(404).json({ error: 'Membership not found' });
      void logAudit(getDB(), {
        action: 'MEMBER_ROLE_CHANGED', user_id: req.user.id,
        target_user_id: req.params.userId, organization_id: req.membership.organization_id, new_role: role
      });
      res.json({ message: 'Role updated' });
    }));

  router.post('/invite',
    inviteLimiter,
    mw.authenticateUser(),
    mw.resolveOrganization(),
    mw.requirePermission('members.manage'),
    asyncHandler(async (req, res) => {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const role = String(req.body?.role || 'viewer');
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Valid email is required' });
      }

      try {
        const domain = email.split('@')[1];
        const mxRecords = await dns.resolveMx(domain);
        if (!mxRecords || mxRecords.length === 0) {
          return res.status(400).json({ error: 'Invalid email id: domain does not exist or cannot receive emails' });
        }
      } catch (err) {
        return res.status(400).json({ error: 'Invalid email id: domain does not exist or cannot receive emails' });
      }

      if (!ROLE_PERMISSIONS[role]) return res.status(400).json({ error: 'Invalid role' });
      if (role === 'super_admin' && req.membership.role !== 'super_admin') {
        return res.status(403).json({ error: 'Only super_admin can grant super_admin' });
      }

      let user = await getDB().collection('users').findOne({ email });
      if (user && user.status === 'suspended') {
        return res.status(400).json({ error: 'This user account is suspended and cannot be invited.' });
      }
      let tempPassword = null;
      let isNewUser = false;

      if (!user) {
        isNewUser = true;
        tempPassword = crypto.randomBytes(12).toString('base64url');
        const passwordHash = await hashPassword(tempPassword);
        const userId = uuidv4();

        user = {
          id: userId,
          name: email.split('@')[0],
          email,
          password_hash: passwordHash,
          email_verified: false,
          must_change_password: true,
          status: 'active',
          current_org_id: req.membership.organization_id,
          created_at: nowIso(),
          updated_at: nowIso()
        };
        try {
          await getDB().collection('users').insertOne(user);
        } catch (insertErr) {
          if (insertErr.code === 11000) {
            isNewUser = false;
            tempPassword = null;
            user = await getDB().collection('users').findOne({ email });
            if (!user || user.status === 'suspended') {
              return res.status(409).json({ error: 'Unable to invite this email address right now.' });
            }
          } else {
            throw insertErr;
          }
        }
      }

      const existingMembership = await getDB().collection('organization_memberships').findOne({
        user_id: user.id, organization_id: req.membership.organization_id
      });

      if (existingMembership) {
        return res.status(400).json({ error: 'User is already a member of this organization' });
      }

      const newMembership = {
        user_id: user.id,
        organization_id: req.membership.organization_id,
        role: role,
        status: 'active',
        created_at: nowIso(),
        updated_at: nowIso()
      };
      try {
        await getDB().collection('organization_memberships').insertOne(newMembership);
      } catch (mErr) {
        if (mErr.code === 11000) {
          return res.status(400).json({ error: 'User is already a member of this organization' });
        }
        throw mErr;
      }

      void logAudit(getDB(), {
        action: 'MEMBER_INVITED', user_id: req.user.id,
        target_user_id: user.id, organization_id: req.membership.organization_id, new_role: role
      });

      let delivered = false;
      try {
        const organization = await getDB().collection('organizations').findOne({ id: req.membership.organization_id });
        const result = await sendInviteEmail(email, req.user.name, organization?.name || 'an organization', role, tempPassword);
        delivered = result.delivered;
      } catch (err) {
        console.error('Failed to send invite email:', err);
      }

      res.json({
        message: delivered ? 'An invitation with login instructions has been sent.'
          : 'Member added, but the invitation email could not be sent. They can use Forgot password on the sign-in page to get access.',
        delivered,
        is_new_user: isNewUser
      });
    })
  );

  router.delete('/members/:userId',
    mw.authenticateUser(),
    mw.resolveOrganization(),
    mw.requirePermission('members.manage'),
    asyncHandler(async (req, res) => {
      if (req.membership.role !== 'super_admin') {
        return res.status(403).json({ error: 'Only super_admin can remove members' });
      }
      if (req.params.userId === req.user.id) {
        return res.status(400).json({ error: 'You cannot remove yourself' });
      }

      const target = await getDB().collection('organization_memberships').findOne({ user_id: req.params.userId, organization_id: req.membership.organization_id });
      if (!target) {
        return res.status(404).json({ error: 'Membership not found' });
      }

      await getDB().collection('organization_memberships').deleteOne({ user_id: req.params.userId, organization_id: req.membership.organization_id });

      await getDB().collection('users').updateOne(
        { id: req.params.userId, current_org_id: req.membership.organization_id },
        { $set: { current_org_id: null } }
      );

      void logAudit(getDB(), {
        action: 'MEMBER_REMOVED', user_id: req.user.id,
        target_user_id: req.params.userId, organization_id: req.membership.organization_id
      });

      res.json({ message: 'Member removed successfully' });
    })
  );

  // ================= AUDIT LOGS =================
  // Strictly scoped to the active organization to prevent cross-tenant event leakage.
  router.get('/audit-logs',
    mw.authenticateUser(),
    mw.resolveOrganization(),
    mw.requirePermission('audit.read'),
    asyncHandler(async (req, res) => {
      const logs = await getDB().collection('audit_logs').find(
        { organization_id: req.membership.organization_id },
        { projection: { _id: 0 } }
      ).sort({ timestamp: -1 }).limit(200).toArray();
      res.json(logs);
    }));

  module.exports = router;
