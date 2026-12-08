const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const PersonalAssignment = require("../models/Assignment");
const ClassroomAssignment = require("../models/ClassroomAssignment");
const classroomAssignmentRoutes = require("../routes/classroomAssignmentRoutes");
const { ClassroomAssignmentError, createClassroomAssignmentService } = require("../services/classroomAssignmentService");
const { StorageConfigurationError, createSupabaseStorage } = require("../services/supabaseStorage");
const { validateFileMetadata, validateFileSignature } = require("../middleware/classroomAssignmentUploads");

const objectId = () => new mongoose.Types.ObjectId().toString();
const selected = (value) => ({ select: async () => value });

test("teacher creates a draft classroom assignment owned by the verified teacher", async () => {
    const classroomId = objectId();
    const teacherId = objectId();
    let created;
    const service = createClassroomAssignmentService({
        Classroom: { findOne: (filter) => { assert.deepEqual(filter, { _id: classroomId, teacherId }); return selected({ _id: classroomId }); } },
        ClassroomMembership: {},
        ClassroomAssignment: { create: async (document) => { created = document; return document; } }
    });
    const result = await service.create({ classroomId, teacherId, fields: { title: "Read Chapter", dueDate: new Date("2027-03-20") } });
    assert.equal(result.teacherId, teacherId);
    assert.equal(result.status, "Draft");
    assert.equal(result.classroomId, classroomId);
});

test("non-owner teachers cannot modify another teacher's classroom assignment", async () => {
    const classroomId = objectId();
    const assignmentId = objectId();
    let assignmentLookup = false;
    const service = createClassroomAssignmentService({
        Classroom: { findOne: () => selected(null) },
        ClassroomMembership: {},
        ClassroomAssignment: { findOne: () => { assignmentLookup = true; } }
    });
    await assert.rejects(
        service.update({ classroomId, assignmentId, teacherId: objectId(), fields: { title: "Changed" } }),
        (error) => error instanceof ClassroomAssignmentError && error.status === 404
    );
    assert.equal(assignmentLookup, false);
});

test("an enrolled student lists only published assignments", async () => {
    const classroomId = objectId();
    const studentId = objectId();
    const published = [{ _id: objectId(), title: "Published", status: "Published" }];
    let listFilter;
    const service = createClassroomAssignmentService({
        Classroom: {},
        ClassroomMembership: { findOne: async (filter) => { assert.equal(filter.status, "Active"); return { status: "Active" }; } },
        ClassroomAssignment: { find: (filter) => { listFilter = filter; return { sort: async () => published }; } }
    });
    const result = await service.list({ classroomId, userId: studentId, role: "Student" });
    assert.equal(listFilter.status, "Published");
    assert.equal(result, published);
});

test("students cannot read draft assignments", async () => {
    const classroomId = objectId();
    let assignmentFilter;
    const service = createClassroomAssignmentService({
        Classroom: {},
        ClassroomMembership: { findOne: async () => ({ status: "Active" }) },
        ClassroomAssignment: { findOne: async (filter) => { assignmentFilter = filter; return null; } }
    });
    await assert.rejects(
        service.get({ classroomId, assignmentId: objectId(), userId: objectId(), role: "Student" }),
        (error) => error.status === 404
    );
    assert.equal(assignmentFilter.status, "Published");
});

test("non-enrolled students cannot list or download classroom assignments", async () => {
    const classroomId = objectId();
    let assignmentRead = false;
    const service = createClassroomAssignmentService({
        Classroom: {},
        ClassroomMembership: { findOne: async (filter) => { assert.equal(filter.status, "Active"); return null; } },
        ClassroomAssignment: { find: () => { assignmentRead = true; }, findOne: () => { assignmentRead = true; } }
    });
    await assert.rejects(service.list({ classroomId, userId: objectId(), role: "Student" }), (error) => error.status === 404);
    await assert.rejects(service.getAttachment({ classroomId, assignmentId: objectId(), attachmentId: objectId(), userId: objectId(), role: "Student" }), (error) => error.status === 404);
    assert.equal(assignmentRead, false);
});

test("invalid attachment extension, MIME type and file signature are rejected", () => {
    assert.match(validateFileMetadata({ originalname: "script.exe", mimetype: "application/octet-stream", size: 10 }).error, /Only PDF/);
    assert.match(validateFileMetadata({ originalname: "notes.pdf", mimetype: "text/plain", size: 10 }).error, /do not match/);
    const validation = validateFileMetadata({ originalname: "notes.pdf", mimetype: "application/pdf", size: 10 });
    assert.equal(validateFileSignature({ buffer: Buffer.from("not a PDF") }, validation.extension), false);
    assert.throws(() => classroomAssignmentRoutes.verifyUploadedFiles([{ originalname: "notes.pdf", mimetype: "application/pdf", size: 10, buffer: Buffer.from("not a PDF") }]), /File contents/);
});

test("unauthorized attachment lookup is denied before storage signing", async () => {
    const service = createClassroomAssignmentService({
        Classroom: {},
        ClassroomMembership: { findOne: async () => null },
        ClassroomAssignment: { findOne: () => assert.fail("unauthorized request must not query assignments") }
    });
    await assert.rejects(
        service.getAttachment({ classroomId: objectId(), assignmentId: objectId(), attachmentId: objectId(), userId: objectId(), role: "Student" }),
        (error) => error.status === 404
    );
});

test("personal assignment model keeps its own statuses and owner scope", () => {
    assert.deepEqual(PersonalAssignment.schema.path("status").enumValues, ["Pending", "Completed"]);
    assert.equal(PersonalAssignment.schema.path("ownerId").options.required, true);
    assert.equal(PersonalAssignment.schema.path("classroomId"), undefined);
    assert.deepEqual(ClassroomAssignment.schema.path("status").enumValues, ["Draft", "Published"]);
});

test("classroom assignment responses omit private storage keys", () => {
    const assignment = new ClassroomAssignment({
        classroomId: objectId(),
        teacherId: objectId(),
        title: "Reference reading",
        dueDate: new Date("2027-03-20T00:00:00.000Z"),
        attachments: [{
            originalFilename: "notes.pdf",
            storageKey: "classroom-assignments/private/object.pdf",
            mimeType: "application/pdf",
            fileSize: 42
        }]
    });
    const serialized = JSON.stringify(assignment);
    assert.equal(serialized.includes("storageKey"), false);
    assert.equal(serialized.includes("classroom-assignments/private"), false);
});

test("Supabase adapter fails closed when credentials are absent", async () => {
    const storage = createSupabaseStorage({ env: {}, fetchImpl: async () => { throw new Error("must not call storage"); } });
    assert.equal(storage.isConfigured(), false);
    await assert.rejects(storage.upload("key.pdf", Buffer.from("pdf"), "application/pdf"), StorageConfigurationError);
    await assert.rejects(storage.createSignedDownloadUrl("key.pdf"), StorageConfigurationError);
});

test("Supabase adapter uses a private bucket and returns short-lived signed URLs", async () => {
    const requests = [];
    const storage = createSupabaseStorage({
        env: {
            SUPABASE_URL: "https://storage.example.test",
            SUPABASE_SERVICE_ROLE_KEY: "server-only-test-key",
            SUPABASE_STORAGE_BUCKET: "assignmenthub-private"
        },
        fetchImpl: async (url, config) => {
            requests.push({ url: String(url), config });
            if (String(url).includes("/bucket/")) return { ok: true, json: async () => ({ public: false }) };
            if (String(url).includes("/sign/")) return { ok: true, json: async () => ({ signedURL: "/object/sign/assignmenthub-private/key.pdf?token=short" }) };
            return { ok: true, json: async () => ({}) };
        }
    });
    await storage.upload("classroom-assignments/class/a.pdf", Buffer.from("%PDF-x"), "application/pdf");
    const signedUrl = await storage.createSignedDownloadUrl("classroom-assignments/class/a.pdf", 60, "a.pdf");
    assert.equal(new URL(signedUrl).pathname, "/storage/v1/object/sign/assignmenthub-private/key.pdf");
    assert.equal(requests[0].config.headers.Authorization, "Bearer server-only-test-key");
    assert.equal(JSON.parse(requests[2].config.body).expiresIn, 60);
    assert.equal(JSON.parse(requests[2].config.body).download, "a.pdf");
});

test("Supabase adapter refuses a public bucket", async () => {
    const storage = createSupabaseStorage({
        env: { SUPABASE_URL: "https://storage.example.test", SUPABASE_SERVICE_ROLE_KEY: "server-key", SUPABASE_STORAGE_BUCKET: "public-bucket" },
        fetchImpl: async () => ({ ok: true, json: async () => ({ public: true }) })
    });
    await assert.rejects(storage.createSignedDownloadUrl("file.pdf"), StorageConfigurationError);
});
