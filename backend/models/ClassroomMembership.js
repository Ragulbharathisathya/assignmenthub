const mongoose = require("mongoose");

const membershipSchema = new mongoose.Schema(
    {
        classroomId: { type: mongoose.Schema.Types.ObjectId, ref: "Classroom", required: true },
        studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        joinedAt: { type: Date, default: Date.now, required: true },
        status: { type: String, enum: ["Active", "Removed"], default: "Active", required: true },
        removedAt: { type: Date, default: null }
    },
    { timestamps: true }
);

membershipSchema.index(
    { classroomId: 1, studentId: 1 },
    { unique: true, partialFilterExpression: { status: "Active" }, name: "one_active_membership_per_student_classroom" }
);
membershipSchema.index({ studentId: 1, status: 1, joinedAt: -1 });
membershipSchema.index({ classroomId: 1, status: 1, joinedAt: -1 });

module.exports = mongoose.model("ClassroomMembership", membershipSchema);
