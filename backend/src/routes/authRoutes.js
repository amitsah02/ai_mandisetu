import { cookieOptions } from "../services/session.js";
import jwt from "jsonwebtoken";
import express from "express";
import { rateLimit } from "express-rate-limit";
import {
    registerUser, loginUser, googleLogin, linkGoogleAccount,
    forgotPassword, resetPassword, googlePassword, authError
} from "../controllers/authController.js";
import protect from "../middleware/authMiddleware.js";

const router = express.Router();
const limit = count => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: count,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, code: "RATE_LIMIT", message: "Too many attempts. Try again in 15 minutes." }
});

router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});
router.post("/register", limit(8), registerUser);
router.post("/login", limit(15), loginUser);
router.post("/google", limit(30), googleLogin);
router.post("/google/link", limit(5), linkGoogleAccount);
router.post("/password/forgot", limit(5), forgotPassword);
router.post("/password/reset", limit(8), resetPassword);
router.post("/password/google", limit(5), protect, googlePassword);
router.get("/profile", protect, (req, res) => {
    const { _id, name, email, phone, isActive, isVerified, authProvider } = req.user;
    return res.json({ success: true, user: { _id, name, email, phone, isActive, isVerified, authProvider } });
});
router.get("/session", protect, (req, res) => {
    if (!req.cookieToken || req.headers.authorization) return res.sendStatus(401);
    const { _id, email, name } = req.user;
    res.json({ success: true, browser: true, user: { id: _id, email, name },
        expiresAt: jwt.decode(req.cookieToken).exp * 1000 });
});
router.post("/logout", (req, res) => {
    if (!res.locals.browser) return res.sendStatus(403);
    res.clearCookie("mandi_session", cookieOptions());
    res.json({ success: true });
});
router.use(authError);

export default router;
