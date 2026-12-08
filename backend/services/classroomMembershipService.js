const CLASS_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/;

class MembershipError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const normalizeClassCode = (input) => {
    if (typeof input !== "string") return "";
    const normalized = input.trim().toUpperCase();
    return CLASS_CODE_PATTERN.test(normalized) ? normalized : "";
};

const createClassroomMembershipService = ({ Classroom, ClassroomMembership }) => ({
    async join({ code, studentId }) {
        const classCode = normalizeClassCode(code);
        if (!classCode) throw new MembershipError(400, "Enter a valid classroom code.");

        const classroom = await Classroom.findOne({ classCode, isActive: true }).select("_id");
        if (!classroom) throw new MembershipError(404, "Invalid or inactive classroom code.");

        const filter = { classroomId: classroom._id, studentId, status: "Active" };
        const existing = await ClassroomMembership.findOne(filter);
        if (existing) throw new MembershipError(409, "You have already joined this classroom.");

        try {
            const membership = await ClassroomMembership.create(filter);
            return { classroomId: classroom._id, membership };
        } catch (error) {
            // The partial unique index is the final guard against concurrent join requests.
            if (error.code === 11000) throw new MembershipError(409, "You have already joined this classroom.");
            throw error;
        }
    },

    async listForStudent(studentId) {
        const memberships = await ClassroomMembership.find({ studentId, status: "Active" })
            .sort({ joinedAt: -1 })
            .populate({
                path: "classroomId",
                select: "name subject department semester isActive teacherId",
                populate: { path: "teacherId", select: "name" }
            });

        return memberships.filter((membership) => membership.classroomId).map((membership) => {
            const classroom = membership.classroomId;
            const teacher = classroom.teacherId;
            return {
                membershipId: membership._id,
                joinedAt: membership.joinedAt,
                classroom: {
                    id: classroom._id,
                    name: classroom.name,
                    subject: classroom.subject,
                    department: classroom.department,
                    semester: classroom.semester,
                    isActive: classroom.isActive,
                    teacher: teacher ? { name: teacher.name } : null
                }
            };
        });
    },

    async listStudents({ classroomId, teacherId }) {
        const classroom = await Classroom.findOne({ _id: classroomId, teacherId }).select("_id name subject");
        if (!classroom) throw new MembershipError(404, "Classroom not found.");

        const memberships = await ClassroomMembership.find({ classroomId, status: "Active" })
            .sort({ joinedAt: -1 })
            .populate({ path: "studentId", select: "name" });
        const students = memberships.filter((membership) => membership.studentId).map((membership) => ({
            membershipId: membership._id,
            studentId: membership.studentId._id,
            name: membership.studentId.name,
            joinedAt: membership.joinedAt
        }));
        return { classroom, students };
    },

    async removeStudent({ classroomId, teacherId, studentId }) {
        const classroom = await Classroom.findOne({ _id: classroomId, teacherId }).select("_id");
        if (!classroom) throw new MembershipError(404, "Classroom not found.");

        const membership = await ClassroomMembership.findOneAndUpdate(
            { classroomId, studentId, status: "Active" },
            { $set: { status: "Removed", removedAt: new Date() } },
            { new: true }
        );
        if (!membership) throw new MembershipError(404, "Active student membership not found.");
        return membership;
    },

    async getForUser({ classroomId, userId, role }) {
        if (role === "Teacher") {
            const owned = await Classroom.findOne({ _id: classroomId, teacherId: userId });
            if (!owned) throw new MembershipError(404, "Classroom not found.");
            return owned;
        }

        if (role === "Student") {
            const membership = await ClassroomMembership.findOne({ classroomId, studentId: userId, status: "Active" });
            if (!membership) throw new MembershipError(404, "Classroom not found.");
            const classroom = await Classroom.findOne({ _id: classroomId })
                .select("name subject description department semester isActive teacherId")
                .populate({ path: "teacherId", select: "name" });
            if (!classroom) throw new MembershipError(404, "Classroom not found.");
            const teacher = classroom.teacherId;
            return {
                id: classroom._id,
                name: classroom.name,
                subject: classroom.subject,
                description: classroom.description,
                department: classroom.department,
                semester: classroom.semester,
                isActive: classroom.isActive,
                teacher: teacher ? { name: teacher.name } : null
            };
        }
        throw new MembershipError(403, "You are not allowed to access this classroom.");
    }
});

module.exports = { MembershipError, normalizeClassCode, createClassroomMembershipService };
