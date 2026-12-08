const mongoose = require("mongoose");

class ClassroomAssignmentError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const createClassroomAssignmentService = ({ Classroom, ClassroomMembership, ClassroomAssignment }) => {
    const requireTeacherOwner = async (classroomId, teacherId) => {
        const classroom = await Classroom.findOne({ _id: classroomId, teacherId }).select("_id");
        if (!classroom) throw new ClassroomAssignmentError(404, "Classroom not found.");
        return classroom;
    };

    const requireActiveStudent = async (classroomId, studentId) => {
        const membership = await ClassroomMembership.findOne({ classroomId, studentId, status: "Active" });
        if (!membership) throw new ClassroomAssignmentError(404, "Classroom not found.");
        return membership;
    };

    const requireAccess = async ({ classroomId, userId, role }) => {
        if (!mongoose.isValidObjectId(classroomId)) throw new ClassroomAssignmentError(400, "Invalid classroom ID.");
        if (role === "Teacher") return requireTeacherOwner(classroomId, userId);
        if (role === "Student") return requireActiveStudent(classroomId, userId);
        throw new ClassroomAssignmentError(403, "You are not allowed to access these assignments.");
    };

    const assignmentFilter = ({ classroomId, userId, role, status }) => {
        const filter = { classroomId };
        if (role === "Teacher") filter.teacherId = userId;
        if (role === "Student") filter.status = "Published";
        if (status) filter.status = status;
        return filter;
    };

    const getAccessibleAssignment = async ({ classroomId, assignmentId, userId, role }) => {
        await requireAccess({ classroomId, userId, role });
        if (!mongoose.isValidObjectId(assignmentId)) throw new ClassroomAssignmentError(400, "Invalid assignment ID.");
        const assignment = await ClassroomAssignment.findOne({
            ...assignmentFilter({ classroomId, userId, role }),
            _id: assignmentId
        });
        if (!assignment) throw new ClassroomAssignmentError(404, "Assignment not found.");
        return assignment;
    };

    return {
        requireAccess,

        async create({ classroomId, teacherId, fields }) {
            await requireAccess({ classroomId, userId: teacherId, role: "Teacher" });
            return ClassroomAssignment.create({ ...fields, classroomId, teacherId, status: "Draft", attachments: [] });
        },

        async list({ classroomId, userId, role }) {
            await requireAccess({ classroomId, userId, role });
            return ClassroomAssignment.find(assignmentFilter({ classroomId, userId, role })).sort({ dueDate: 1, createdAt: -1 });
        },

        async get({ classroomId, assignmentId, userId, role }) {
            return getAccessibleAssignment({ classroomId, assignmentId, userId, role });
        },

        async update({ classroomId, assignmentId, teacherId, fields, addAttachments = [], removeAttachmentIds = [] }) {
            await requireAccess({ classroomId, userId: teacherId, role: "Teacher" });
            const assignment = await ClassroomAssignment.findOne({ classroomId, teacherId, _id: assignmentId });
            if (!assignment) throw new ClassroomAssignmentError(404, "Assignment not found.");
            const existingIds = new Set(assignment.attachments.map((attachment) => String(attachment._id)));
            if (removeAttachmentIds.some((id) => !existingIds.has(id))) {
                throw new ClassroomAssignmentError(400, "One or more attachment IDs are invalid.");
            }
            if (assignment.attachments.length - removeAttachmentIds.length + addAttachments.length > 5) {
                throw new ClassroomAssignmentError(400, "An assignment can have no more than 5 attachments.");
            }
            const removedAttachments = assignment.attachments.filter((attachment) => removeAttachmentIds.includes(String(attachment._id)));
            Object.assign(assignment, fields);
            assignment.attachments = assignment.attachments.filter((attachment) => !removeAttachmentIds.includes(String(attachment._id)));
            assignment.attachments.push(...addAttachments);
            await assignment.save();
            return { assignment, removedAttachments };
        },

        async publish({ classroomId, assignmentId, teacherId }) {
            await requireAccess({ classroomId, userId: teacherId, role: "Teacher" });
            const assignment = await ClassroomAssignment.findOneAndUpdate(
                { classroomId, teacherId, _id: assignmentId },
                { $set: { status: "Published" } },
                { new: true, runValidators: true }
            );
            if (!assignment) throw new ClassroomAssignmentError(404, "Assignment not found.");
            return assignment;
        },

        async delete({ classroomId, assignmentId, teacherId }) {
            await requireAccess({ classroomId, userId: teacherId, role: "Teacher" });
            const assignment = await ClassroomAssignment.findOneAndDelete({ classroomId, teacherId, _id: assignmentId });
            if (!assignment) throw new ClassroomAssignmentError(404, "Assignment not found.");
            return assignment;
        },

        async getAttachment({ classroomId, assignmentId, attachmentId, userId, role }) {
            const assignment = await getAccessibleAssignment({ classroomId, assignmentId, userId, role });
            const attachment = assignment.attachments.id(attachmentId);
            if (!attachment) throw new ClassroomAssignmentError(404, "Attachment not found.");
            return attachment;
        }
    };
};

module.exports = { ClassroomAssignmentError, createClassroomAssignmentService };
