const test = require("node:test");
const assert = require("node:assert/strict");
const ClassroomMembership = require("../models/ClassroomMembership");
const { authorizeRoles } = require("../middleware/authMiddleware");
const { MembershipError, normalizeClassCode, createClassroomMembershipService } = require("../services/classroomMembershipService");

const selected = (value) => ({ select: async () => value });
const mockResponse = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json() { return this; } });

test("class code normalization trims and uppercases, and rejects malformed codes", () => {
    assert.equal(normalizeClassCode("  abcdefghjk "), "ABCDEFGHJK");
    assert.equal(normalizeClassCode("ABC-123"), "");
    assert.equal(normalizeClassCode(""), "");
});

test("student enrollment creates an active membership for the authenticated student", async () => {
    const created = [];
    const Classroom = {
        findOne(filter) {
            assert.deepEqual(filter, { classCode: "ABCDEFGHJK", isActive: true });
            return selected({ _id: "class-1" });
        }
    };
    const Membership = {
        async findOne(filter) { assert.deepEqual(filter, { classroomId: "class-1", studentId: "student-auth-id", status: "Active" }); return null; },
        async create(document) { created.push(document); return { _id: "membership-1", ...document }; }
    };
    const service = createClassroomMembershipService({ Classroom, ClassroomMembership: Membership });
    const result = await service.join({ code: " abcdefghjk ", studentId: "student-auth-id" });
    assert.equal(result.membership._id, "membership-1");
    assert.equal(created[0].studentId, "student-auth-id");
    assert.equal(created[0].status, "Active");
});

test("duplicate active enrollment is rejected, including a unique-index race", async () => {
    const classroom = { findOne: () => selected({ _id: "class-1" }) };
    const alreadyJoined = createClassroomMembershipService({
        Classroom: classroom,
        ClassroomMembership: { findOne: async () => ({ _id: "membership-1" }), create: async () => assert.fail("must not create") }
    });
    await assert.rejects(
        alreadyJoined.join({ code: "ABCDEFGHJK", studentId: "student-1" }),
        (error) => error instanceof MembershipError && error.status === 409
    );

    const concurrentJoin = createClassroomMembershipService({
        Classroom: classroom,
        ClassroomMembership: { findOne: async () => null, create: async () => { throw { code: 11000 }; } }
    });
    await assert.rejects(
        concurrentJoin.join({ code: "ABCDEFGHJK", studentId: "student-1" }),
        (error) => error instanceof MembershipError && error.status === 409
    );
});

test("students cannot join a deactivated classroom", async () => {
    const service = createClassroomMembershipService({
        Classroom: { findOne: (filter) => { assert.equal(filter.isActive, true); return selected(null); } },
        ClassroomMembership: { findOne: async () => assert.fail("must not check membership"), create: async () => assert.fail("must not create") }
    });
    await assert.rejects(
        service.join({ code: "ABCDEFGHJK", studentId: "student-1" }),
        (error) => error instanceof MembershipError && error.status === 404
    );
});

test("teacher-only membership access rejects students", () => {
    const req = { auth: { role: "Student" } };
    const res = mockResponse();
    let continued = false;
    authorizeRoles("Teacher")(req, res, () => { continued = true; });
    assert.equal(continued, false);
    assert.equal(res.statusCode, 403);
});

test("teacher ownership is checked before listing students or removing a membership", async () => {
    let membershipRead = false;
    let membershipUpdate = false;
    const Classroom = {
        findOne(filter) {
            assert.equal(filter.teacherId, "teacher-2");
            return selected(null);
        }
    };
    const Membership = {
        find() { membershipRead = true; },
        findOneAndUpdate() { membershipUpdate = true; }
    };
    const service = createClassroomMembershipService({ Classroom, ClassroomMembership: Membership });

    await assert.rejects(service.listStudents({ classroomId: "class-1", teacherId: "teacher-2" }), (error) => error.status === 404);
    await assert.rejects(service.removeStudent({ classroomId: "class-1", teacherId: "teacher-2", studentId: "student-1" }), (error) => error.status === 404);
    assert.equal(membershipRead, false);
    assert.equal(membershipUpdate, false);
});

test("students without an active membership cannot read classroom details", async () => {
    let classroomRead = false;
    const service = createClassroomMembershipService({
        Classroom: { findOne: () => { classroomRead = true; return selected({ _id: "class-1" }); } },
        ClassroomMembership: { findOne: async (filter) => { assert.equal(filter.status, "Active"); return null; } }
    });
    await assert.rejects(
        service.getForUser({ classroomId: "class-1", userId: "student-1", role: "Student" }),
        (error) => error instanceof MembershipError && error.status === 404
    );
    assert.equal(classroomRead, false);
});

test("student classroom list is limited to active memberships and public teacher fields", async () => {
    let membershipFilter;
    let populateOptions;
    const memberships = [{
        _id: "membership-1",
        joinedAt: new Date("2026-01-01T00:00:00Z"),
        classroomId: {
            _id: "class-1", name: "Biology", subject: "Science", department: "Arts",
            semester: "Spring", isActive: true, classCode: "PRIVATE123",
            teacherId: { name: "Teacher Name", email: "private@example.com" }
        }
    }];
    const query = {
        sort() { return this; },
        populate(options) { populateOptions = options; return Promise.resolve(memberships); }
    };
    const service = createClassroomMembershipService({
        Classroom: {},
        ClassroomMembership: { find(filter) { membershipFilter = filter; return query; } }
    });
    const result = await service.listForStudent("student-1");
    assert.deepEqual(membershipFilter, { studentId: "student-1", status: "Active" });
    assert.equal(populateOptions.populate.select, "name");
    assert.equal(result[0].classroom.teacher.name, "Teacher Name");
    assert.equal("email" in result[0].classroom.teacher, false);
    assert.equal("classCode" in result[0].classroom, false);
});

test("removing a student marks the membership removed and preserves the record", async () => {
    let update;
    const existingMembership = { _id: "membership-1", status: "Removed" };
    const service = createClassroomMembershipService({
        Classroom: { findOne: () => selected({ _id: "class-1" }) },
        ClassroomMembership: {
            findOneAndUpdate: async (...args) => { update = args; return existingMembership; }
        }
    });
    const result = await service.removeStudent({ classroomId: "class-1", teacherId: "teacher-1", studentId: "student-1" });
    assert.equal(result, existingMembership);
    assert.deepEqual(update[0], { classroomId: "class-1", studentId: "student-1", status: "Active" });
    assert.equal(update[1].$set.status, "Removed");
    assert.ok(update[1].$set.removedAt instanceof Date);
});

test("membership schema has a partial unique index for active enrollments", () => {
    const activeIndex = ClassroomMembership.schema.indexes().find(([keys, options]) =>
        keys.classroomId === 1 && keys.studentId === 1 && options.unique && options.partialFilterExpression?.status === "Active"
    );
    assert.ok(activeIndex);
});
