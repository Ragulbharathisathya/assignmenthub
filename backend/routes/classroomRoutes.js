const express = require("express");
const mongoose = require("mongoose");
const Classroom = require("../models/Classroom");
const ClassroomMembership = require("../models/ClassroomMembership");
const { authenticate, authorizeRoles } = require("../middleware/authMiddleware");
const { MembershipError, normalizeClassCode, createClassroomMembershipService } = require("../services/classroomMembershipService");
const classroomAssignmentRoutes = require("./classroomAssignmentRoutes");

const router = express.Router();
const fields = {
    name: { required: true, max: 100 },
    subject: { required: true, max: 100 },
    description: { required: false, max: 1000 },
    department: { required: false, max: 120 },
    semester: { required: false, max: 80 }
};

const validateClassroomInput = (body, partial = false) => {
    const errors = {};
    const data = {};
    const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
    for (const key of Object.keys(input)) {
        if (!Object.hasOwn(fields, key)) errors[key] = "This field is not allowed.";
    }
    for (const [key, rules] of Object.entries(fields)) {
        if (!Object.hasOwn(input, key)) {
            if (!partial && rules.required) errors[key] = `${key} is required.`;
            continue;
        }
        if (typeof input[key] !== "string") {
            errors[key] = `${key} must be text.`;
            continue;
        }
        const value = input[key].trim();
        if (rules.required && !value) errors[key] = `${key} is required.`;
        else if (value.length > rules.max) errors[key] = `${key} must be ${rules.max} characters or fewer.`;
        else data[key] = value;
    }
    if (partial && Object.keys(data).length === 0 && Object.keys(errors).length === 0) {
        errors.body = "Provide at least one classroom field to update.";
    }
    return { errors, data };
};

const validateEmptyBody = (body) => !body || (typeof body === "object" && !Array.isArray(body) && Object.keys(body).length === 0);

const membershipService = createClassroomMembershipService({ Classroom, ClassroomMembership });
const sendMembershipError = (res, error) => {
    if (error instanceof MembershipError) {
        return res.status(error.status).json({ success: false, message: error.message });
    }
    return res.status(500).json({ success: false, message: "Unable to process classroom membership." });
};

router.use(authenticate);

router.post("/join", authorizeRoles("Student"), async (req, res) => {
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    if (Object.keys(body).some((key) => key !== "code")) {
        return res.status(400).json({ success: false, message: "Only the classroom code may be provided." });
    }
    const code = normalizeClassCode(body.code);
    if (!code) return res.status(400).json({ success: false, message: "Enter a valid classroom code." });

    try {
        const result = await membershipService.join({ code, studentId: req.auth.userId });
        return res.status(201).json({
            success: true,
            message: "You joined the classroom successfully.",
            data: { membershipId: result.membership._id, classroomId: result.classroomId }
        });
    } catch (error) {
        return sendMembershipError(res, error);
    }
});

router.get("/my-classrooms", authorizeRoles("Student"), async (req, res) => {
    try {
        const classrooms = await membershipService.listForStudent(req.auth.userId);
        return res.json({ success: true, count: classrooms.length, data: classrooms });
    } catch (error) {
        return sendMembershipError(res, error);
    }
});

router.get("/:id/students", authorizeRoles("Teacher"), async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid classroom ID." });
    try {
        const result = await membershipService.listStudents({ classroomId: req.params.id, teacherId: req.auth.userId });
        return res.json({ success: true, classroom: result.classroom, count: result.students.length, data: result.students });
    } catch (error) {
        return sendMembershipError(res, error);
    }
});

router.delete("/:id/students/:studentId", authorizeRoles("Teacher"), async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.studentId)) {
        return res.status(400).json({ success: false, message: "Invalid classroom or student ID." });
    }
    try {
        const membership = await membershipService.removeStudent({
            classroomId: req.params.id,
            teacherId: req.auth.userId,
            studentId: req.params.studentId
        });
        return res.json({ success: true, message: "Student removed from the classroom.", data: { membershipId: membership._id, status: membership.status } });
    } catch (error) {
        return sendMembershipError(res, error);
    }
});

router.use("/:id/assignments", classroomAssignmentRoutes);

router.get("/:id", async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid classroom ID." });
    try {
        const classroom = await membershipService.getForUser({
            classroomId: req.params.id,
            userId: req.auth.userId,
            role: req.auth.role
        });
        return res.json({ success: true, data: classroom });
    } catch (error) {
        return sendMembershipError(res, error);
    }
});

router.use(authorizeRoles("Teacher"));

router.post("/", async (req, res) => {
    const { errors, data } = validateClassroomInput(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ success: false, errors });

    for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
            const classroom = await Classroom.create({ ...data, teacherId: req.auth.userId });
            return res.status(201).json({ success: true, data: classroom });
        } catch (error) {
            if (error.code === 11000 && error.keyPattern?.classCode && attempt < 4) continue;
            if (error.name === "ValidationError") return res.status(400).json({ success: false, message: "Classroom details are invalid." });
            return res.status(500).json({ success: false, message: "Unable to create classroom." });
        }
    }
    return res.status(503).json({ success: false, message: "Unable to generate a unique classroom code. Try again." });
});

router.get("/", async (req, res) => {
    try {
        const classrooms = await Classroom.find({ teacherId: req.auth.userId }).sort({ createdAt: -1 });
        const membershipCounts = classrooms.length ? await ClassroomMembership.aggregate([
                { $match: { classroomId: { $in: classrooms.map((classroom) => classroom._id) }, status: "Active" } },
                { $group: { _id: "$classroomId", studentCount: { $sum: 1 } } }
            ]) : [];
        const counts = new Map(membershipCounts.map((entry) => [String(entry._id), entry.studentCount]));
        const data = classrooms.map((classroom) => ({
            ...classroom.toObject(),
            studentCount: counts.get(String(classroom._id)) || 0
        }));
        return res.json({ success: true, count: data.length, data });
    } catch (_error) {
        return res.status(500).json({ success: false, message: "Unable to load classrooms." });
    }
});

router.put("/:id", async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid classroom ID." });
    const { errors, data } = validateClassroomInput(req.body, true);
    if (Object.keys(errors).length) return res.status(400).json({ success: false, errors });
    try {
        const classroom = await Classroom.findOneAndUpdate(
            { _id: req.params.id, teacherId: req.auth.userId },
            { $set: data },
            { new: true, runValidators: true }
        );
        if (!classroom) return res.status(404).json({ success: false, message: "Classroom not found." });
        return res.json({ success: true, data: classroom });
    } catch (_error) {
        return res.status(400).json({ success: false, message: "Unable to update classroom." });
    }
});

router.post("/:id/regenerate-code", async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid classroom ID." });
    if (!validateEmptyBody(req.body)) return res.status(400).json({ success: false, message: "This endpoint does not accept a request body." });
    for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
            const classroom = await Classroom.findOneAndUpdate(
                { _id: req.params.id, teacherId: req.auth.userId },
                { $set: { classCode: Classroom.generateClassCode() } },
                { new: true, runValidators: true }
            );
            if (!classroom) return res.status(404).json({ success: false, message: "Classroom not found." });
            return res.json({ success: true, data: classroom });
        } catch (error) {
            if (error.code === 11000 && error.keyPattern?.classCode && attempt < 4) continue;
            return res.status(500).json({ success: false, message: "Unable to regenerate classroom code." });
        }
    }
    return res.status(503).json({ success: false, message: "Unable to generate a unique classroom code. Try again." });
});

router.patch("/:id/deactivate", async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid classroom ID." });
    if (!validateEmptyBody(req.body)) return res.status(400).json({ success: false, message: "This endpoint does not accept a request body." });
    try {
        const classroom = await Classroom.findOneAndUpdate(
            { _id: req.params.id, teacherId: req.auth.userId },
            { $set: { isActive: false } },
            { new: true }
        );
        if (!classroom) return res.status(404).json({ success: false, message: "Classroom not found." });
        return res.json({ success: true, data: classroom });
    } catch (_error) {
        return res.status(500).json({ success: false, message: "Unable to deactivate classroom." });
    }
});

router.validateClassroomInput = validateClassroomInput;
router.validateEmptyBody = validateEmptyBody;
module.exports = router;
