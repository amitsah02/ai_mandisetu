import { cookieOptions } from "../services/session.js";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { firebaseAdminAuth } from "../config/firebaseAdmin.js";
import { recoveryConfigured, sendRecovery } from "../services/recoveryMail.js";

const normalizeEmail = value => typeof value === "string" ? value.trim().toLowerCase() : "";
const validEmail = email => email.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email);
const validPassword = (value, min = 1) => typeof value === "string" &&
    value.length >= min && !!value.trim() && Buffer.byteLength(value, "utf8") <= 72;
const digest = token => createHash("sha256").update(token).digest("hex");

function failure(res, status, code, message) {
    return res.status(status).json({ success: false, code, message });
}
const conflict = res => failure(res, 409, "GOOGLE_CONFLICT",
    "Use your password or choose another Google account. Your accounts have been kept separate.");
const inactive = res => failure(res, 403, "INACTIVE", "This account is inactive. Contact support.");
const invalidPassword = res => failure(res, 400, "PASSWORD_FORMAT",
    "Use at least 8 characters and no more than 72 bytes.");
const expired = res => failure(res, 400, "RESET_EXPIRED", "Request a new password reset link.");
const publicUser = user => ({ id: user._id, name: user.name, email: user.email });

function issueSession(res, user, status = 200) {
    if (!user.isActive) return inactive(res);
    const token = jwt.sign(
        { userId: user._id.toString(), version: user.sessionVersion ?? 0 },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "1d", algorithm: "HS256" }
    );
    const expiresAt = jwt.decode(token).exp * 1000;
    if (res.locals.browser) {
        res.cookie("mandi_session", token, { ...cookieOptions(), expires: new Date(expiresAt) });
        return res.status(status).json({ success: true, browser: true, expiresAt, user: publicUser(user) });
    }
    return res.status(status).json({ success: true, token, expiresAt, user: publicUser(user) });
}

export async function registerUser(req, res) {
    const { name, phone, password } = req.body || {};
    const email = normalizeEmail(req.body?.email);
    if (!validEmail(email) || typeof name !== "string" || !name.trim() ||
        (phone !== undefined && (typeof phone !== "string" || !/^[6-9]\d{9}$/.test(phone)))) {
        return failure(res, 400, "INVALID_DETAILS", "Check your name and email.");
    }
    if (!validPassword(password, 8)) return invalidPassword(res);
    const duplicate = () => failure(res, 409, "EMAIL_TAKEN", "Sign in or recover your existing account.");
    if (await User.findOne({ email })) return duplicate();
    try {
        const user = await User.create({
            name: name.trim(), email, phone, password: await bcrypt.hash(password, 10), authProvider: "local"
        });
        return issueSession(res, user, 201);
    } catch (error) {
        if (error.code === 11000) return duplicate();
        throw error;
    }
}

const dummyHash = bcrypt.hashSync(randomBytes(32).toString("hex"), 10);

export async function loginUser(req, res) {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!validEmail(email) || !validPassword(password)) {
        return failure(res, 400, "INVALID_DETAILS", "Check your email and password.");
    }
    const user = await User.findOne({ email }).select("+password");
    // The original signup provider is historical. Either origin can now have a password.
    const matches = await bcrypt.compare(password, user?.password || dummyHash);
    if (!user?.password || !matches) {
        return failure(res, 401, "INVALID_LOGIN", "Check your email and password or continue with Google.");
    }
    return issueSession(res, user);
}

async function googleIdentity(req, res, fresh = false) {
    const token = req.body?.firebaseToken;
    if (typeof token !== "string" || !token.trim()) {
        failure(res, 400, "TOKEN_REQUIRED", "Please choose your Google account.");
        return;
    }
    if (!firebaseAdminAuth) {
        failure(res, 503, "GOOGLE_UNAVAILABLE", "Google sign-in is unavailable.");
        return;
    }
    let decoded;
    try {
        decoded = await firebaseAdminAuth.verifyIdToken(token, true);
    } catch (error) {
        if (!String(error.code).startsWith("auth/")) throw error;
        failure(res, 401, "INVALID_TOKEN", "Please sign in with Google again.");
        return;
    }
    const { uid, name, auth_time: signedIn } = decoded;
    const email = normalizeEmail(decoded.email);
    if (typeof uid !== "string" || !uid.trim() || !validEmail(email) ||
        decoded.email_verified !== true || decoded.firebase?.sign_in_provider !== "google.com") {
        failure(res, 403, "INVALID_IDENTITY", "Choose a verified Google account.");
        return;
    }
    const age = Date.now() / 1000 - signedIn;
    if (fresh && (!Number.isInteger(signedIn) || age > 300 || age < -30)) {
        failure(res, 401, "INVALID_TOKEN", "For your security, sign in with Google again.");
        return;
    }
    return { uid, email, name };
}

function googleHandler(linking) {
    return async (req, res) => {
        const password = req.body?.password;
        if (linking && !validPassword(password)) {
            return failure(res, 400, "INVALID_PASSWORD", "Enter your existing password.");
        }
        const identity = await googleIdentity(req, res);
        if (!identity) return;
        const { uid, email, name } = identity;
        const owner = await User.findOne({ firebaseUid: uid });
        if (owner) {
            // Never transfer a linked UID, even if another user's password was supplied.
            if (owner.firebaseUid !== uid || normalizeEmail(owner.email) !== email || linking) {
                return conflict(res);
            }
            return issueSession(res, owner);
        }

        const local = await User.findOne({ email }).select("+password");
        if (!local) {
            if (linking) return conflict(res);
            const user = await User.create({
                name: name?.trim() || email.split("@")[0], email, firebaseUid: uid, authProvider: "google"
            });
            return issueSession(res, user);
        }
        if (!local.isActive) return inactive(res);
        if (local.firebaseUid != null || !local.password) return conflict(res);
        if (!linking) {
            return failure(res, 409, "ACCOUNT_LINK_REQUIRED", "Confirm your password to connect Google.");
        }
        if (!await bcrypt.compare(password, local.password)) {
            return failure(res, 401, "INVALID_PASSWORD", "Check your password and try again.");
        }

        // Recheck both ownership proofs in one write. The unique index arbitrates UID races.
        const linked = await User.findOneAndUpdate(
            { _id: local._id, email, isActive: true, password: local.password, firebaseUid: null },
            { $set: { firebaseUid: uid } },
            { returnDocument: "after", runValidators: true }
        );
        if (!linked || linked.firebaseUid !== uid || normalizeEmail(linked.email) !== email) return conflict(res);
        return issueSession(res, linked);
    };
}

export const googleLogin = googleHandler(false);
export const linkGoogleAccount = googleHandler(true);

const clearReset = { resetDigest: 1, resetExpires: 1 };

async function changePassword(filter, password) {
    const hash = await bcrypt.hash(password, 10);
    return User.findOneAndUpdate(
        { ...filter, isActive: true },
        { $set: { password: hash }, $unset: clearReset, $inc: { sessionVersion: 1 } },
        { returnDocument: "after", runValidators: true }
    );
}

// Requires a MandiSetu session AND a recent sign-in to this exact linked Google account.
export async function googlePassword(req, res) {
    const { password, action } = req.body || {};
    if (!validPassword(password, 8)) return invalidPassword(res);
    if (!["set", "replace"].includes(action)) return failure(res, 400, "INVALID_ACTION", "Choose a password action.");
    const identity = await googleIdentity(req, res, true);
    if (!identity) return;
    const { uid, email } = identity;
    if (req.user.firebaseUid !== uid || normalizeEmail(req.user.email) !== email) return conflict(res);
    const current = await User.findById(req.user._id).select("+password");
    if (!current || !!current.password !== (action === "replace") ||
        current.sessionVersion !== req.user.sessionVersion) return conflict(res);
    const user = await changePassword({
        _id: current._id, email, firebaseUid: uid, password: current.password ?? null
    }, password);
    if (!user) return conflict(res);
    return issueSession(res, user);
}

async function deliverReset(email) {
    const user = await User.findOne({ email, isActive: true }).select("+password");
    if (!user?.password) return;
    const token = randomBytes(32).toString("hex");
    const resetDigest = digest(token);
    const saved = await User.findOneAndUpdate(
        { _id: user._id, email, isActive: true, password: user.password },
        { $set: { resetDigest, resetExpires: new Date(Date.now() + 15 * 60_000) } },
        { returnDocument: "after" }
    );
    if (!saved) return;
    try {
        await sendRecovery(email, token);
    } catch {
        await User.updateOne({ _id: user._id, resetDigest }, { $unset: clearReset });
        throw new Error("Recovery delivery failed");
    }
}

export function forgotPassword(req, res) {
    const email = normalizeEmail(req.body?.email);
    if (!validEmail(email)) return failure(res, 400, "INVALID_EMAIL", "Enter a valid email.");
    if (!recoveryConfigured()) {
        return failure(res, 503, "MAIL_UNAVAILABLE", "Email recovery is unavailable. Try a linked Google account.");
    }
    // Identical response and no SMTP timing signal for unknown, disabled or Google-only accounts.
    void deliverReset(email).catch(() => console.error("Password recovery delivery failed"));
    return res.status(202).json({ success: true });
}

export async function resetPassword(req, res) {
    const { token, password } = req.body || {};
    if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return expired(res);
    if (!validPassword(password, 8)) return invalidPassword(res);
    const user = await changePassword({ resetDigest: digest(token), resetExpires: { $gt: new Date() } }, password);
    if (!user) return expired(res);
    return res.json({ success: true });
}

export function authError(error, req, res, next) {
    if (res.headersSent) return next(error);
    if (error.code === 11000) return conflict(res);
    return failure(res, 500, "UNAVAILABLE", "Sign-in is temporarily unavailable. Please try again.");
}
