const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");
const User = require("../models/User");
const { authenticate } = require("../middleware/authMiddleware");

const router = express.Router();
const cookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api"
});
const csrfCookieOptions = () => ({ ...cookieOptions(), httpOnly: false, maxAge: 60 * 60 * 1000 });
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "Too many authentication attempts. Try again later." }
});

const validateRegistration = ({ name, email, password, role }) => {
    const normalizedName = typeof name === "string" ? name.trim() : "";
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const errors = {};
    if (normalizedName.length < 2 || normalizedName.length > 80) errors.name = "Name must be between 2 and 80 characters.";
    if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) errors.email = "Enter a valid email address.";
    if (typeof password !== "string" || password.length < 10 || Buffer.byteLength(password, "utf8") > 72) errors.password = "Password must be at least 10 characters and no more than 72 UTF-8 bytes.";
    if (!["Teacher", "Student"].includes(role)) errors.role = "Choose Teacher or Student.";
    return { errors, normalizedName, normalizedEmail };
};

const signToken = (user) => jwt.sign(
    { role: user.role },
    process.env.JWT_SECRET,
    { subject: user.id, expiresIn: "1h", algorithm: "HS256" }
);

const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role });
const respondWithSession = (req, res, user, status = 200) => {
    const token = signToken(user);
    if (req.get("x-client-type") === "native") {
        return res.status(status).json({ success: true, user: publicUser(user), accessToken: token, tokenType: "Bearer", expiresIn: 3600 });
    }
    res.cookie("assignmenthub_token", token, { ...cookieOptions(), maxAge: 60 * 60 * 1000 });
    return res.status(status).json({ success: true, user: publicUser(user) });
};

router.get("/csrf", (req, res) => {
    const token = crypto.randomBytes(32).toString("hex");
    res.cookie("assignmenthub_csrf", token, csrfCookieOptions());
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, csrfToken: token });
});

router.post("/register", authLimiter, async (req, res) => {
    const { errors, normalizedName, normalizedEmail } = validateRegistration(req.body || {});
    if (Object.keys(errors).length) return res.status(400).json({ success: false, errors });

    try {
        const passwordHash = await bcrypt.hash(req.body.password, 12);
        const user = await User.create({ name: normalizedName, email: normalizedEmail, passwordHash, role: req.body.role });
        return respondWithSession(req, res, user, 201);
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ success: false, message: "An account with this email already exists." });
        if (error.name === "ValidationError") return res.status(400).json({ success: false, message: "Registration details are invalid." });
        return res.status(500).json({ success: false, message: "Unable to register right now." });
    }
});

router.post("/login", authLimiter, async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!email || email.length > 254 || !password || Buffer.byteLength(password, "utf8") > 72) {
        return res.status(400).json({ success: false, message: "Enter a valid email and password." });
    }

    try {
        const user = await User.findOne({ email }).select("+passwordHash");
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
            return res.status(401).json({ success: false, message: "Invalid email or password." });
        }
        return respondWithSession(req, res, user);
    } catch (_error) {
        return res.status(500).json({ success: false, message: "Unable to sign in right now." });
    }
});

router.post("/logout", (req, res) => {
    res.clearCookie("assignmenthub_token", cookieOptions());
    return res.json({ success: true, message: "Signed out." });
});

router.get("/me", authenticate, async (req, res) => {
    try {
        const user = await User.findById(req.auth.userId);
        if (!user) {
            res.clearCookie("assignmenthub_token", cookieOptions());
            return res.status(401).json({ success: false, message: "Authentication required." });
        }
        return res.json({ success: true, user: publicUser(user) });
    } catch (_error) {
        return res.status(401).json({ success: false, message: "Authentication required." });
    }
});

router.validateRegistration = validateRegistration;
module.exports = router;
