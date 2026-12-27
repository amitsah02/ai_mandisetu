import { sessionUser } from "../services/session.js";

const protect = async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    try {
        const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1] || req.cookieToken;
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Not authorized, token missing"
            });
        }

        const user = await sessionUser(token);
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Please sign in again"
            });
        }

        if (!user.isActive) {
            return res.status(403).json({
                success: false,
                message: "Account is inactive"
            });
        }

        req.user = user;

        next();

    } catch (error) {
        if (
            error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError" ||
            error.name === "NotBeforeError" ||
            error.name === "CastError"
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired token"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

export default protect;
