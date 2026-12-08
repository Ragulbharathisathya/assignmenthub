
const crypto = require("crypto");

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

const csrfProtection = (allowedOrigins) => (req, res, next) => {
    if (safeMethods.has(req.method)) return next();

    const origin = req.get("origin");

    // Browser requests must come from an allowed origin.
    if (origin && !allowedOrigins.includes(origin)) {
        return res.status(403).json({
            success: false,
            message: "Request origin is not allowed."
        });
    }

    // Bearer-authenticated requests do not require CSRF tokens.
    if ((req.get("authorization") || "").startsWith("Bearer ")) {
        return next();
    }

    // Native clients have no browser origin. Do not let the native header
    // bypass CSRF checks when a browser origin is present.
    if (!origin && req.get("x-client-type") === "native") return next();

    // Unsafe cookie-authenticated requests must identify an allowed origin.
    if (!origin) {
        return res.status(403).json({
            success: false,
            message: "Request origin is required."
        });
    }

    const cookieToken = req.cookies?.assignmenthub_csrf;
    const headerToken = req.get("x-csrf-token");

    const cookieBuffer = Buffer.from(cookieToken || "");
    const headerBuffer = Buffer.from(headerToken || "");

    if (
        !cookieToken ||
        !headerToken ||
        cookieBuffer.length !== headerBuffer.length ||
        !crypto.timingSafeEqual(cookieBuffer, headerBuffer)
    ) {
        return res.status(403).json({
            success: false,
            message: "CSRF validation failed. Refresh and try again."
        });
    }

    return next();
};

module.exports = { csrfProtection };
