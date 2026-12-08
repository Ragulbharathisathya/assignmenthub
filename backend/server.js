
// Load environment variables
require("dotenv").config();

const express = require("express");
const connectDB = require("./config/db");
const assignmentRoutes = require("./routes/assignmentRoutes");
const authRoutes = require("./routes/authRoutes");
const classroomRoutes = require("./routes/classroomRoutes");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const { csrfProtection } = require("./middleware/csrfMiddleware");
// Create Express application
const app = express();

const PORT = process.env.PORT || 5050;
const allowedOrigins = (process.env.FRONTEND_ORIGINS || "http://localhost:5173")
    .split(",").map((origin) => origin.trim()).filter(Boolean);

if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token", "X-Client-Type"],
    maxAge: 600
}));
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());
app.use("/api", csrfProtection(allowedOrigins));

// Home API
app.get("/", (req, res) => {
    res.json({
        message: "Welcome to AssignmentHub Backend!",
        status: "Server is running successfully"
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/classrooms", classroomRoutes);
app.use("/api/assignments", assignmentRoutes);

// Health check API
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "AssignmentHub API is healthy"
    });
});

// Connect MongoDB first, then start server
const startServer = async () => {
    try {
        if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) {
            throw new Error("JWT_SECRET must be configured with at least 32 bytes.");
        }
        await connectDB();

        app.listen(PORT, () => {
            console.log(
                `AssignmentHub server running at http://localhost:${PORT}`
            );
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

if (require.main === module) startServer();

module.exports = { app, startServer };
