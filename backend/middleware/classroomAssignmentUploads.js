const path = require("path");
const multer = require("multer");

const allowedMimeTypes = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation"
};

const getMaxFileSizeBytes = (value = process.env.MAX_ATTACHMENT_SIZE_MB) => {
    const megabytes = Number(value);
    const limit = Number.isFinite(megabytes) && megabytes >= 1 && megabytes <= 100 ? megabytes : 10;
    return Math.floor(limit * 1024 * 1024);
};

const safeOriginalFilename = (originalname) => path.basename(String(originalname || "").replace(/\\/g, "/"))
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 255);

const validateFileMetadata = (file, maxSizeBytes = getMaxFileSizeBytes()) => {
    const originalFilename = safeOriginalFilename(file.originalname);
    const extension = path.extname(originalFilename).toLowerCase();
    if (!originalFilename || originalFilename.length > 255 || !allowedMimeTypes[extension]) {
        return { error: "Only PDF, DOC, DOCX, PPT and PPTX files are allowed." };
    }
    if (file.mimetype !== allowedMimeTypes[extension]) {
        return { error: "The file extension and MIME type do not match." };
    }
    if (typeof file.size === "number" && file.size > maxSizeBytes) {
        return { error: "The file exceeds the configured upload size limit." };
    }
    return { originalFilename, extension, mimeType: allowedMimeTypes[extension] };
};

const validateFileSignature = (file, extension) => {
    const buffer = file.buffer;
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) return false;
    if (extension === ".pdf") return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
    if (extension === ".doc" || extension === ".ppt") {
        return buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
    }
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
};

const maxFileSizeBytes = getMaxFileSizeBytes();
const multerUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileSizeBytes, files: 5 },
    fileFilter(_req, file, callback) {
        const validation = validateFileMetadata(file, maxFileSizeBytes);
        if (validation.error) return callback(new Error(validation.error));
        file.assignmentOriginalFilename = validation.originalFilename;
        file.assignmentExtension = validation.extension;
        return callback(null, true);
    }
});

const uploadClassroomAttachments = (req, res, next) => {
    if (!req.is("multipart/form-data")) return next();
    multerUpload.array("attachments", 5)(req, res, (error) => {
        if (!error) return next();
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({ success: false, message: error.message || "Invalid file upload." });
    });
};

module.exports = {
    allowedMimeTypes,
    getMaxFileSizeBytes,
    safeOriginalFilename,
    validateFileMetadata,
    validateFileSignature,
    uploadClassroomAttachments
};
