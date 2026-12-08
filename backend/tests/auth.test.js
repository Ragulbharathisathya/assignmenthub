const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const authRoutes = require("../routes/authRoutes");
const { authenticate, authorizeRoles } = require("../middleware/authMiddleware");
const { csrfProtection } = require("../middleware/csrfMiddleware");
const Classroom = require("../models/Classroom");
const classroomRoutes = require("../routes/classroomRoutes");

process.env.JWT_SECRET = "test-secret-that-is-at-least-32-bytes-long";

const mockResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});

test("registration validation normalizes email and accepts only supported roles", () => {
    const result = authRoutes.validateRegistration({
        name: "  Ada Student ", email: " ADA@EXAMPLE.COM ",
        password: "a-long-test-password", role: "Student"
    });
    assert.deepEqual(result.errors, {});
    assert.equal(result.normalizedName, "Ada Student");
    assert.equal(result.normalizedEmail, "ada@example.com");

    const invalid = authRoutes.validateRegistration({ name: "A", email: "bad", password: "short", role: "Admin" });
    assert.deepEqual(Object.keys(invalid.errors).sort(), ["email", "name", "password", "role"]);
});

test("User model normalizes email and never serializes passwordHash", async () => {
    const user = new User({ name: "Test User", email: "TEST@EXAMPLE.COM", passwordHash: "hash", role: "Teacher" });
    await user.validate();
    assert.equal(user.email, "test@example.com");
    assert.equal(JSON.stringify(user).includes("passwordHash"), false);
});

test("authentication accepts a signed bearer token and role middleware checks claims", () => {
    const token = jwt.sign({ role: "Teacher" }, process.env.JWT_SECRET, { subject: "student-id", expiresIn: "1h" });
    const req = { get: (name) => name === "authorization" ? `Bearer ${token}` : undefined };
    const res = mockResponse();
    let passed = false;
    authenticate(req, res, () => { passed = true; });
    assert.equal(passed, true);
    assert.equal(req.auth.userId, "student-id");
    assert.equal(req.auth.role, "Teacher");

    const roleRes = mockResponse();
    let authorized = false;
    authorizeRoles("Teacher")(req, roleRes, () => { authorized = true; });
    assert.equal(authorized, true);

    const deniedRes = mockResponse();
    authorizeRoles("Student")(req, deniedRes, () => {});
    assert.equal(deniedRes.statusCode, 403);
});

test("authentication rejects missing and invalid tokens", () => {
    for (const req of [{ get: () => undefined }, { get: () => "Bearer invalid" }]) {
        const res = mockResponse();
        authenticate(req, res, () => assert.fail("must not authenticate"));
        assert.equal(res.statusCode, 401);
    }
});

test("CSRF middleware protects browser writes and permits originless native authentication", () => {
    const guard = csrfProtection(["http://localhost:5173"]);
    const makeRequest = ({ origin, csrfCookie, csrfHeader, clientType, authorization } = {}) => ({
        method: "POST",
        cookies: csrfCookie ? { assignmenthub_csrf: csrfCookie } : {},
        get(name) {
            return ({
                origin,
                "x-csrf-token": csrfHeader,
                "x-client-type": clientType,
                authorization
            })[name];
        }
    });
    const assertPasses = (req) => {
        let passed = false;
        guard(req, mockResponse(), () => { passed = true; });
        assert.equal(passed, true);
    };
    const assertRejected = (req) => {
        const response = mockResponse();
        let passed = false;
        guard(req, response, () => { passed = true; });
        assert.equal(passed, false);
        assert.equal(response.statusCode, 403);
    };

    assertPasses(makeRequest({
        origin: "http://localhost:5173",
        csrfCookie: "same-token",
        csrfHeader: "same-token"
    }));
    assertRejected(makeRequest({ origin: "http://localhost:5173" }));
    assertRejected(makeRequest({
        origin: "http://localhost:5173",
        csrfCookie: "cookie-token",
        csrfHeader: "different-token"
    }));
    assertRejected(makeRequest({
        origin: "https://untrusted.example",
        clientType: "native"
    }));

    // Native login has no browser Origin and is allowed to use the existing
    // login route's X-Client-Type response behavior.
    assertPasses(makeRequest({ clientType: "native" }));
    assertPasses(makeRequest({ authorization: "Bearer native-token" }));

    // The native header alone cannot bypass browser-origin CSRF validation.
    assertRejected(makeRequest({ origin: "http://localhost:5173", clientType: "native" }));
    assertRejected(makeRequest({ clientType: "native", origin: "https://untrusted.example" }));
    assertRejected(makeRequest());
});

test("classroom codes are secure-format random codes", () => {
    const codes = Array.from({ length: 20 }, () => Classroom.generateClassCode());
    assert.equal(new Set(codes).size, codes.length);
    assert.ok(codes.every((code) => /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/.test(code)));
});

test("classroom validation trims fields and rejects owner or code supplied by clients", () => {
    const valid = classroomRoutes.validateClassroomInput({
        name: "  Biology 101 ", subject: " Biology ", description: "Intro course", semester: "Fall"
    });
    assert.deepEqual(valid.errors, {});
    assert.equal(valid.data.name, "Biology 101");

    const invalid = classroomRoutes.validateClassroomInput({
        name: "Class", subject: "Math", teacherId: "attacker", classCode: "MYCODE"
    });
    assert.equal(invalid.errors.teacherId, "This field is not allowed.");
    assert.equal(invalid.errors.classCode, "This field is not allowed.");
    assert.equal(classroomRoutes.validateEmptyBody(undefined), true);
    assert.equal(classroomRoutes.validateEmptyBody({ unexpected: true }), false);
});
