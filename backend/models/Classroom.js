const crypto = require("crypto");
const mongoose = require("mongoose");

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generateClassCode = () => Array.from(
    crypto.randomBytes(10),
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]
).join("");

const classroomSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 100 },
        subject: { type: String, required: true, trim: true, maxlength: 100 },
        description: { type: String, trim: true, default: "", maxlength: 1000 },
        department: { type: String, trim: true, default: "", maxlength: 120 },
        semester: { type: String, trim: true, default: "", maxlength: 80 },
        teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        classCode: { type: String, required: true, unique: true, default: generateClassCode },
        isActive: { type: Boolean, default: true }
    },
    { timestamps: true }
);

classroomSchema.index({ teacherId: 1, createdAt: -1 });
classroomSchema.statics.generateClassCode = generateClassCode;

module.exports = mongoose.model("Classroom", classroomSchema);
