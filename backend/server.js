
const express = require("express");

// Create an Express application
const app = express();

// Server port
const PORT = 5050;

// Middleware to read JSON data
app.use(express.json());

// First API route
app.get("/", (req, res) => {
    res.json({
        message: "Welcome to AssignmentHub Backend!",
        status: "Server is running successfully"
    });
});

// Health check API
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "AssignmentHub API is healthy"
    });
});

// Start the server
app.listen(PORT, () => {
    console.log(`AssignmentHub server running at http://localhost:${PORT}`);
});
