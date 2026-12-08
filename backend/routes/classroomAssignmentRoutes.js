const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const Classroom = require("../models/Classroom");
const ClassroomMembership = require("../models/ClassroomMembership");
const ClassroomAssignment = require("../models/ClassroomAssignment");
const { authenticate, authorizeRoles } = require("../middleware/authMiddleware");
const {
    getMaxFileSizeBytes,
    validateFileMetadata,
    validateFileSignature,
    uploadClassroomAttachments
} = require("../middleware/classroomAssignmentUploads");
const { ClassroomAssignmentError, createClassroomAssignmentService } = require("../services/classroomAssignmentService");
const { StorageConfigurationError, createSupabaseStorage } = require("../services/supabaseStorage");

const router = express.Router({ mergeParams: true });
const service = createClassroomAssignmentService({ Classroom, ClassroomMembership, ClassroomAssignment });
const storage = createSupabaseStorage();
const maxAttachments = 5;
const allowedBodyFields = new Set(["title", "instructions", "dueDate", "removeAttachmentIds"]);

const validateAssignmentBody = (body, partial = false) => {
    const errors = {};
    const fields = {};
    const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
    for (const key of Object.keys(input)) {
        if (!allowedBodyFields.has(key)) errors[key] = "This field is not allowed.";
    }

    for (const key of ["title", "instructions"]) {
        if (!Object.hasOwn(input, key)) continue;
        if (typeof input[key] !== "string") {
            errors[key] = `${key} must be text.`;
            continue;
        }
        const value = input[key].trim();
        const max = key === "title" ? 160 : 10000;
        if (key === "title" && !value) errors[key] = "Assignment title is required.";
        else if (value.length > max) errors[key] = `${key} must be ${max} characters or fewer.`;
        else fields[key] = value;
    }

    if (!partial && !Object.hasOwn(input, "title")) errors.title = "Assignment title is required.";
    if (Object.hasOwn(input, "dueDate")) {
        if (typeof input.dueDate !== "string" || !input.dueDate.trim() || input.dueDate.length > 64 || Number.isNaN(new Date(input.dueDate).getTime())) {
            errors.dueDate = "Enter a valid due date.";
        } else {
            fields.dueDate = new Date(input.dueDate);
        }
    } else if (!partial) {
        errors.dueDate = "Due date is required.";
    }

    let removeAttachmentIds = [];
    if (Object.hasOwn(input, "removeAttachmentIds")) {
        try {
            removeAttachmentIds = typeof input.removeAttachmentIds === "string"
                ? JSON.parse(input.removeAttachmentIds)
                : input.removeAttachmentIds;
        } catch (_error) {
            errors.removeAttachmentIds = "Attachment IDs must be a JSON array.";
        }
        if (!Array.isArray(removeAttachmentIds) || removeAttachmentIds.length > maxAttachments ||
            removeAttachmentIds.some((id) => typeof id !== "string" || !mongoose.isValidObjectId(id)) ||
            new Set(removeAttachmentIds).size !== removeAttachmentIds.length) {
            errors.removeAttachmentIds = "Attachment IDs are invalid.";
        }
    }

    if (partial && Object.keys(fields).length === 0 && removeAttachmentIds.length === 0 && Object.keys(errors).length === 0) {
        errors.body = "Provide at least one field to update.";
    }
    return { errors, fields, removeAttachmentIds };
};

const sendError = (res, error) => {
    if (error instanceof ClassroomAssignmentError || error instanceof StorageConfigurationError || Number.isInteger(error.status)) {
        return res.status(error.status).json({ success: false, message: error.message });
    }
    if (error.name === "ValidationError") return res.status(400).json({ success: false, message: "Assignment details are invalid." });
    return res.status(500).json({ success: false, message: "Unable to process classroom assignment." });
};

const validateClassroomId = (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid classroom ID." });
    return next();
};

const verifyTeacherOwnership = async (req, res, next) => {
    try {
        await service.requireAccess({ classroomId: req.params.id, userId: req.auth.userId, role: "Teacher" });
        return next();
    } catch (error) {
        return sendError(res, error);
    }
};

const requireConfiguredStorageForMultipart = (req, res, next) => {
    if (req.is("multipart/form-data") && !storage.isConfigured()) {
        return res.status(503).json({ success: false, message: "File storage is not configured. Save the assignment without attachments or configure private Supabase Storage." });
    }
    return next();
};

const verifyUploadedFiles = (files) => {
    const maxFileSize = getMaxFileSizeBytes();
    for (const file of files) {
        const validation = validateFileMetadata({ ...file, originalname: file.assignmentOriginalFilename || file.originalname }, maxFileSize);
        if (validation.error || !validateFileSignature(file, validation.extension)) {
            throw new ClassroomAssignmentError(400, validation.error || "File contents do not match the declared file type.");
        }
        file.assignmentOriginalFilename = validation.originalFilename;
    }
};

const uploadFiles = async (classroomId, assignmentId, files) => {
    const attachments = [];
    const uploadedKeys = [];
    try {
        for (const file of files) {
            const key = `classroom-assignments/${classroomId}/${assignmentId}/${crypto.randomUUID()}${file.assignmentExtension}`;
            await storage.upload(key, file.buffer, file.mimetype);
            uploadedKeys.push(key);
            attachments.push({
                originalFilename: file.assignmentOriginalFilename,
                storageKey: key,
                mimeType: file.mimetype,
                fileSize: file.size,
                uploadedAt: new Date()
            });
        }
        return { attachments, uploadedKeys };
    } catch (error) {
        await cleanupStorage(uploadedKeys);
        throw error;
    }
};

const cleanupStorage = async (keys) => {
    if (!keys.length || !storage.isConfigured()) return;
    try { await storage.remove(keys); } catch (_error) { /* Leave private orphan cleanup to storage retention/ops. */ }
};

const uploadMiddleware = [requireConfiguredStorageForMultipart, uploadClassroomAttachments];

router.use(authenticate);

router.post("/", authorizeRoles("Teacher"), validateClassroomId, verifyTeacherOwnership, ...uploadMiddleware, async (req, res) => {
    if (req.body && Object.hasOwn(req.body, "removeAttachmentIds")) {
        return res.status(400).json({ success: false, message: "New assignments cannot remove attachments." });
    }
    const { errors, fields } = validateAssignmentBody(req.body, false);
    if (Object.keys(errors).length) return res.status(400).json({ success: false, errors });
    const files = req.files || [];
    try {
        verifyUploadedFiles(files);
        const assignment = await service.create({
            classroomId: req.params.id,
            teacherId: req.auth.userId,
            fields
        });
        let uploadedKeys = [];
        try {
            const uploaded = await uploadFiles(req.params.id, assignment._id, files);
            uploadedKeys = uploaded.uploadedKeys;
            assignment.attachments.push(...uploaded.attachments);
            await assignment.save();
        } catch (error) {
            await cleanupStorage(uploadedKeys);
            await ClassroomAssignment.deleteOne({ _id: assignment._id, classroomId: req.params.id, teacherId: req.auth.userId });
            throw error;
        }
        return res.status(201).json({ success: true, data: assignment });
    } catch (error) {
        return sendError(res, error);
    }
});

router.get("/", validateClassroomId, async (req, res) => {
    try {
        const assignments = await service.list({ classroomId: req.params.id, userId: req.auth.userId, role: req.auth.role });
        return res.json({ success: true, count: assignments.length, data: assignments });
    } catch (error) {
        return sendError(res, error);
    }
});

router.get("/:assignmentId/attachments/:attachmentId", validateClassroomId, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.assignmentId) || !mongoose.isValidObjectId(req.params.attachmentId)) {
        return res.status(400).json({ success: false, message: "Invalid assignment or attachment ID." });
    }
    try {
        const attachment = await service.getAttachment({
            classroomId: req.params.id,
            assignmentId: req.params.assignmentId,
            attachmentId: req.params.attachmentId,
            userId: req.auth.userId,
            role: req.auth.role
        });
        const expiresIn = Math.min(300, Math.max(30, Number(process.env.SIGNED_ATTACHMENT_URL_TTL_SECONDS) || 60));
        const downloadUrl = await storage.createSignedDownloadUrl(attachment.storageKey, expiresIn, attachment.originalFilename);
        res.set("Cache-Control", "no-store");
        return res.json({ success: true, downloadUrl, expiresIn });
    } catch (error) {
        return sendError(res, error);
    }
});

router.get("/:assignmentId", validateClassroomId, async (req, res) => {
    try {
        const assignment = await service.get({
            classroomId: req.params.id,
            assignmentId: req.params.assignmentId,
            userId: req.auth.userId,
            role: req.auth.role
        });
        return res.json({ success: true, data: assignment });
    } catch (error) {
        return sendError(res, error);
    }
});

router.put("/:assignmentId", authorizeRoles("Teacher"), validateClassroomId, verifyTeacherOwnership, ...uploadMiddleware, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.assignmentId)) return res.status(400).json({ success: false, message: "Invalid assignment ID." });
    const { errors, fields, removeAttachmentIds } = validateAssignmentBody(req.body, true);
    if (Object.keys(errors).length) return res.status(400).json({ success: false, errors });
    const files = req.files || [];
    try {
        verifyUploadedFiles(files);
        const uploaded = await uploadFiles(req.params.id, req.params.assignmentId, files);
        let result;
        try {
            result = await service.update({
                classroomId: req.params.id,
                assignmentId: req.params.assignmentId,
                teacherId: req.auth.userId,
                fields,
                addAttachments: uploaded.attachments,
                removeAttachmentIds
            });
        } catch (error) {
            await cleanupStorage(uploaded.uploadedKeys);
            throw error;
        }
        await cleanupStorage(result.removedAttachments.map((attachment) => attachment.storageKey));
        return res.json({ success: true, data: result.assignment });
    } catch (error) {
        return sendError(res, error);
    }
});

router.patch("/:assignmentId/publish", authorizeRoles("Teacher"), validateClassroomId, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.assignmentId)) return res.status(400).json({ success: false, message: "Invalid assignment ID." });
    if (req.body && Object.keys(req.body).length) return res.status(400).json({ success: false, message: "This endpoint does not accept a request body." });
    try {
        const assignment = await service.publish({ classroomId: req.params.id, assignmentId: req.params.assignmentId, teacherId: req.auth.userId });
        return res.json({ success: true, data: assignment });
    } catch (error) {
        return sendError(res, error);
    }
});

router.delete("/:assignmentId", authorizeRoles("Teacher"), validateClassroomId, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.assignmentId)) return res.status(400).json({ success: false, message: "Invalid assignment ID." });
    if (req.body && (typeof req.body !== "object" || Object.keys(req.body).length > 0)) {
        return res.status(400).json({ success: false, message: "This endpoint does not accept a request body." });
    }
    try {
        const assignment = await service.delete({ classroomId: req.params.id, assignmentId: req.params.assignmentId, teacherId: req.auth.userId });
        await cleanupStorage(assignment.attachments.map((attachment) => attachment.storageKey));
        return res.json({ success: true, message: "Classroom assignment deleted." });
    } catch (error) {
        return sendError(res, error);
    }
});

router.validateAssignmentBody = validateAssignmentBody;
router.verifyUploadedFiles = verifyUploadedFiles;
module.exports = router;
