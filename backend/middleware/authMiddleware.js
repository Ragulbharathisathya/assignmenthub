const jwt = require("jsonwebtoken");

const getToken = (req) => {
    const authorization = req.get("authorization") || "";
    if (authorization.startsWith("Bearer ")) {
        return { token: authorization.slice(7), method: "bearer" };
    }
    return { token: req.cookies?.assignmenthub_token, method: "cookie" };
};

const authenticate = (req, res, next) => {
    const { token, method } = getToken(req);
    if (!token || !process.env.JWT_SECRET) {
        return res.status(401).json({ success: false, message: "Authentication required." });
    }

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        req.auth = { userId: payload.sub, role: payload.role, method };
        return next();
    } catch (_error) {
        return res.status(401).json({ success: false, message: "Authentication required." });
    }
};

const authorizeRoles = (...roles) => (req, res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
        return res.status(403).json({ success: false, message: "You are not allowed to access this resource." });
    }
    return next();
};

module.exports = { authenticate, authorizeRoles };
