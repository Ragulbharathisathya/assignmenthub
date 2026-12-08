
const express = require("express");
const router = express.Router();

const Assignment = require("../models/Assignment");
const { authenticate, authorizeRoles } = require("../middleware/authMiddleware");

router.use(authenticate, authorizeRoles("Teacher", "Student"));

// GET - Fetch all assignments
router.get("/", async (req, res) => {
    try {
        const assignments = await Assignment.find({ ownerId: req.auth.userId }).sort({ createdAt: -1 });

        res.json({
            success: true,
            count: assignments.length,
            data: assignments
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// POST - Create assignment
router.post("/", async (req, res) => {
    try {
        const { title, subject, dueDate } = req.body;

        const assignment = await Assignment.create({
            title,
            subject,
            dueDate,
            ownerId: req.auth.userId
        });

        res.status(201).json({
            success: true,
            message: "Assignment created successfully",
            data: assignment
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
});

// PUT - Update assignment
router.put("/:id", async (req, res) => {
    try {
        const { title, subject, dueDate, status } = req.body;
        const updates = {};
        if (title !== undefined) updates.title = title;
        if (subject !== undefined) updates.subject = subject;
        if (dueDate !== undefined) updates.dueDate = dueDate;
        if (status !== undefined) updates.status = status;
        const assignment = await Assignment.findOneAndUpdate(
            { _id: req.params.id, ownerId: req.auth.userId },
            updates,
            {
                new: true,
                runValidators: true
            }
        );

        if (!assignment) {
            return res.status(404).json({
                success: false,
                message: "Assignment not found"
            });
        }

        res.json({
            success: true,
            message: "Assignment updated successfully",
            data: assignment
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
});

// DELETE - Delete assignment
router.delete("/:id", async (req, res) => {
    try {
        const assignment = await Assignment.findOneAndDelete({
            _id: req.params.id,
            ownerId: req.auth.userId
        });

        if (!assignment) {
            return res.status(404).json({
                success: false,
                message: "Assignment not found"
            });
        }

        res.json({
            success: true,
            message: "Assignment deleted successfully",
            data: assignment
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
