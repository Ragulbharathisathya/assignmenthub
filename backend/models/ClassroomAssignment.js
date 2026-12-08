const mongoose = require("mongoose");

const attachmentSchema = new mongoose.Schema(
    {
        originalFilename: { type: String, required: true, trim: true, maxlength: 255 },
        storageKey: { type: String, required: true, trim: true },
        mimeType: {
            type: String,
            required: true,
            enum: [
                "application/pdf",
                "application/msword",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "application/vnd.ms-powerpoint",
                "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            ]
        },
        fileSize: { type: Number, required: true, min: 1 },
        uploadedAt: { type: Date, default: Date.now, required: true }
    },
    { _id: true }
);

attachmentSchema.set("toJSON", {
    transform(_document, result) {
        delete result.storageKey;
        delete result.__v;
        return result;
    }
});

const classroomAssignmentSchema = new mongoose.Schema(
    {
        classroomId: { type: mongoose.Schema.Types.ObjectId, ref: "Classroom", required: true },
        teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        title: { type: String, required: true, trim: true, maxlength: 160 },
        instructions: { type: String, trim: true, default: "", maxlength: 10000 },
        dueDate: { type: Date, required: true },
        status: { type: String, enum: ["Draft", "Published"], default: "Draft", required: true },
        attachments: { type: [attachmentSchema], default: [] }
    },
    { timestamps: true }
);

classroomAssignmentSchema.index({ classroomId: 1, status: 1, dueDate: 1 });
classroomAssignmentSchema.index({ classroomId: 1, teacherId: 1, createdAt: -1 });

module.exports = mongoose.model("ClassroomAssignment", classroomAssignmentSchema);
