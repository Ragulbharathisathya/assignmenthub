
import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  ClipboardList,
  RefreshCw,
  GraduationCap,
  Copy,
  School,
  Users,
  KeyRound,
} from "lucide-react";

import {
  getCurrentUser,
  initializeCsrf,
  logout,
  getAssignments,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  getClassrooms,
  createClassroom,
  updateClassroom,
  regenerateClassroomCode,
  deactivateClassroom,
  joinClassroom,
  getMyClassrooms,
  getClassroom,
  getClassroomStudents,
  removeClassroomStudent,
  getClassroomAssignments,
  createClassroomAssignment,
  updateClassroomAssignment,
  publishClassroomAssignment,
  deleteClassroomAssignment,
  getClassroomAttachmentDownload,
} from "./services/api";
import AuthScreen from "./AuthScreen";

import "./App.css";

const emptyForm = {
  title: "",
  subject: "",
  dueDate: "",
};

const emptyClassroomForm = {
  name: "",
  subject: "",
  description: "",
  department: "",
  semester: "",
};

const emptyClassroomAssignmentForm = { title: "", instructions: "", dueDate: "" };

const formatFileSize = (size) => {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

// MongoDB serializes the date-only form value as UTC midnight. Keep its
// calendar portion intact and compare it with today's local calendar date.
const getDateKey = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return "";
};

const getTodayKey = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
};

const getDueCategory = (assignment, todayKey) => {
  if (assignment.status === "Completed") return "";
  const dueKey = getDateKey(assignment.dueDate);
  if (!dueKey) return "";
  if (dueKey < todayKey) return "Overdue";
  if (dueKey === todayKey) return "Due Today";
  return "Upcoming";
};

function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [activePage, setActivePage] = useState("dashboard");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [classrooms, setClassrooms] = useState([]);
  const [classroomsLoading, setClassroomsLoading] = useState(true);
  const [showClassroomForm, setShowClassroomForm] = useState(false);
  const [editingClassroomId, setEditingClassroomId] = useState(null);
  const [classroomForm, setClassroomForm] = useState(emptyClassroomForm);
  const [classroomSaving, setClassroomSaving] = useState(false);
  const [copiedClassroomId, setCopiedClassroomId] = useState(null);
  const [studentClassrooms, setStudentClassrooms] = useState([]);
  const [studentClassroomsLoading, setStudentClassroomsLoading] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joiningClassroom, setJoiningClassroom] = useState(false);
  const [joinMessage, setJoinMessage] = useState(null);
  const [selectedClassroom, setSelectedClassroom] = useState(null);
  const [classroomDetailLoading, setClassroomDetailLoading] = useState(false);
  const [teacherStudents, setTeacherStudents] = useState([]);
  const [studentsClassroom, setStudentsClassroom] = useState(null);
  const [teacherStudentsLoading, setTeacherStudentsLoading] = useState(false);
  const [selectedTeacherClassroom, setSelectedTeacherClassroom] = useState(null);
  const [teacherClassroomAssignments, setTeacherClassroomAssignments] = useState([]);
  const [teacherAssignmentsLoading, setTeacherAssignmentsLoading] = useState(false);
  const [showClassroomAssignmentForm, setShowClassroomAssignmentForm] = useState(false);
  const [editingClassroomAssignment, setEditingClassroomAssignment] = useState(null);
  const [classroomAssignmentForm, setClassroomAssignmentForm] = useState(emptyClassroomAssignmentForm);
  const [assignmentFiles, setAssignmentFiles] = useState([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState([]);
  const [classroomAssignmentSaving, setClassroomAssignmentSaving] = useState(false);
  const [studentClassroomAssignments, setStudentClassroomAssignments] = useState([]);
  const [studentAssignmentsLoading, setStudentAssignmentsLoading] = useState(false);

  // Fetch assignments from backend
  const fetchAssignments = async () => {
    try {
      setError("");
      const response = await getAssignments();
      setAssignments(response.data || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load assignments. Check your backend server."
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchClassrooms = async () => {
    setClassroomsLoading(true);
    try {
      const response = await getClassrooms();
      setClassrooms(response.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load your classrooms.");
    } finally {
      setClassroomsLoading(false);
    }
  };

  const fetchStudentClassrooms = async () => {
    setStudentClassroomsLoading(true);
    try {
      const response = await getMyClassrooms();
      setStudentClassrooms(response.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load your classrooms.");
    } finally {
      setStudentClassroomsLoading(false);
    }
  };

  const fetchClassroomAssignments = async (classroomId) => {
    setTeacherAssignmentsLoading(true);
    try {
      const response = await getClassroomAssignments(classroomId);
      setTeacherClassroomAssignments(response.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load classroom assignments.");
    } finally {
      setTeacherAssignmentsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        await initializeCsrf();
        const currentUser = await getCurrentUser();
        if (active) {
          setUser(currentUser || null);
          setAuthError("");
        }
      } catch (requestError) {
        if (active) {
          setUser(null);
          if (requestError.response?.status === 401) {
            setAuthError("");
          } else if (requestError.response) {
            setAuthError(requestError.response.data?.message || "Unable to restore your session. Please sign in.");
          } else {
            setAuthError("Unable to connect to AssignmentHub. Check that the backend is running.");
          }
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    restoreSession();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (user) {
      setLoading(true);
      fetchAssignments();
      if (user.role === "Teacher") fetchClassrooms();
      else {
        setClassrooms([]);
        fetchStudentClassrooms();
      }
    }
  }, [user]);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openCreateClassroom = () => {
    setEditingClassroomId(null);
    setClassroomForm(emptyClassroomForm);
    setShowClassroomForm(true);
  };

  const openEditClassroom = (classroom) => {
    setEditingClassroomId(classroom._id);
    setClassroomForm({
      name: classroom.name,
      subject: classroom.subject,
      description: classroom.description || "",
      department: classroom.department || "",
      semester: classroom.semester || "",
    });
    setShowClassroomForm(true);
  };

  const handleClassroomSubmit = async (event) => {
    event.preventDefault();
    setClassroomSaving(true);
    setError("");
    try {
      if (editingClassroomId) {
        await updateClassroom(editingClassroomId, classroomForm);
      } else {
        await createClassroom(classroomForm);
      }
      setShowClassroomForm(false);
      setEditingClassroomId(null);
      setClassroomForm(emptyClassroomForm);
      await fetchClassrooms();
    } catch (err) {
      const errors = err.response?.data?.errors;
      setError(err.response?.data?.message || Object.values(errors || {})[0] || "Unable to save classroom.");
    } finally {
      setClassroomSaving(false);
    }
  };

  const handleCopyClassCode = async (classroom) => {
    try {
      await navigator.clipboard.writeText(classroom.classCode);
      setCopiedClassroomId(classroom._id);
      window.setTimeout(() => setCopiedClassroomId(null), 1800);
    } catch (_err) {
      setError("Could not copy the class code. Please copy it manually.");
    }
  };

  const handleRegenerateClassCode = async (classroom) => {
    if (!window.confirm(`Regenerate the code for “${classroom.name}”? The current code will stop working.`)) return;
    try {
      setError("");
      await regenerateClassroomCode(classroom._id);
      await fetchClassrooms();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to regenerate classroom code.");
    }
  };

  const handleDeactivateClassroom = async (classroom) => {
    if (!window.confirm(`Deactivate “${classroom.name}”?`)) return;
    try {
      setError("");
      await deactivateClassroom(classroom._id);
      await fetchClassrooms();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to deactivate classroom.");
    }
  };

  const handleJoinClassroom = async (event) => {
    event.preventDefault();
    setJoiningClassroom(true);
    setJoinMessage(null);
    try {
      await joinClassroom(joinCode.trim().toUpperCase());
      setJoinCode("");
      setJoinMessage({ type: "success", text: "You joined the classroom successfully." });
      await fetchStudentClassrooms();
    } catch (err) {
      setJoinMessage({ type: "error", text: err.response?.data?.message || "Unable to join this classroom." });
    } finally {
      setJoiningClassroom(false);
    }
  };

  const openStudentClassroom = async (classroomId) => {
    setClassroomDetailLoading(true);
    setSelectedClassroom({ id: classroomId });
    setStudentAssignmentsLoading(true);
    setStudentClassroomAssignments([]);
    setError("");
    try {
      const [classroomResponse, assignmentsResponse] = await Promise.all([
        getClassroom(classroomId),
        getClassroomAssignments(classroomId),
      ]);
      setSelectedClassroom(classroomResponse.data);
      setStudentClassroomAssignments(assignmentsResponse.data || []);
    } catch (err) {
      setSelectedClassroom(null);
      setError(err.response?.data?.message || "Unable to open this classroom.");
    } finally {
      setClassroomDetailLoading(false);
      setStudentAssignmentsLoading(false);
    }
  };

  const openTeacherStudentList = async (classroom) => {
    setStudentsClassroom(classroom);
    setTeacherStudents([]);
    setTeacherStudentsLoading(true);
    try {
      const response = await getClassroomStudents(classroom._id);
      setTeacherStudents(response.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load classroom students.");
    } finally {
      setTeacherStudentsLoading(false);
    }
  };

  const handleRemoveStudent = async (student) => {
    if (!studentsClassroom || !window.confirm(`Remove ${student.name} from “${studentsClassroom.name}”?`)) return;
    try {
      setError("");
      await removeClassroomStudent(studentsClassroom._id, student.studentId);
      const response = await getClassroomStudents(studentsClassroom._id);
      setTeacherStudents(response.data || []);
      await fetchClassrooms();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to remove this student.");
    }
  };

  const openTeacherClassroom = async (classroom) => {
    setSelectedTeacherClassroom(classroom);
    setShowClassroomAssignmentForm(false);
    setEditingClassroomAssignment(null);
    setStudentsClassroom(null);
    await fetchClassroomAssignments(classroom._id);
  };

  const openCreateClassroomAssignment = () => {
    setEditingClassroomAssignment(null);
    setClassroomAssignmentForm(emptyClassroomAssignmentForm);
    setAssignmentFiles([]);
    setRemovedAttachmentIds([]);
    setShowClassroomAssignmentForm(true);
  };

  const openEditClassroomAssignment = (assignment) => {
    setEditingClassroomAssignment(assignment);
    setClassroomAssignmentForm({
      title: assignment.title,
      instructions: assignment.instructions || "",
      dueDate: assignment.dueDate.slice(0, 10),
    });
    setAssignmentFiles([]);
    setRemovedAttachmentIds([]);
    setShowClassroomAssignmentForm(true);
  };

  const handleClassroomAssignmentSubmit = async (publishAfterSave = false) => {
    if (!selectedTeacherClassroom) return;
    setClassroomAssignmentSaving(true);
    setError("");
    try {
      const classroomId = selectedTeacherClassroom._id;
      let saved;
      if (editingClassroomAssignment) {
        const response = await updateClassroomAssignment(
          classroomId,
          editingClassroomAssignment._id,
          classroomAssignmentForm,
          assignmentFiles,
          removedAttachmentIds,
        );
        saved = response.data;
      } else {
        const response = await createClassroomAssignment(classroomId, classroomAssignmentForm, assignmentFiles);
        saved = response.data;
      }

      setEditingClassroomAssignment(saved);
      setAssignmentFiles([]);
      setRemovedAttachmentIds([]);
      if (publishAfterSave && saved.status !== "Published") {
        const response = await publishClassroomAssignment(classroomId, saved._id);
        saved = response.data;
      }
      setShowClassroomAssignmentForm(false);
      setEditingClassroomAssignment(null);
      setClassroomAssignmentForm(emptyClassroomAssignmentForm);
      await fetchClassroomAssignments(classroomId);
    } catch (err) {
      const errors = err.response?.data?.errors;
      setError(err.response?.data?.message || Object.values(errors || {})[0] || "Unable to save classroom assignment.");
    } finally {
      setClassroomAssignmentSaving(false);
    }
  };

  const handlePublishClassroomAssignment = async (assignment) => {
    if (!selectedTeacherClassroom) return;
    try {
      await publishClassroomAssignment(selectedTeacherClassroom._id, assignment._id);
      await fetchClassroomAssignments(selectedTeacherClassroom._id);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to publish this assignment.");
    }
  };

  const handleDeleteClassroomAssignment = async (assignment) => {
    if (!selectedTeacherClassroom || !window.confirm(`Delete “${assignment.title}” and its reference files?`)) return;
    try {
      await deleteClassroomAssignment(selectedTeacherClassroom._id, assignment._id);
      if (editingClassroomAssignment?._id === assignment._id) setShowClassroomAssignmentForm(false);
      await fetchClassroomAssignments(selectedTeacherClassroom._id);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to delete this assignment.");
    }
  };

  const handleDownloadClassroomAttachment = async (classroomId, assignment, attachment) => {
    try {
      const response = await getClassroomAttachmentDownload(classroomId, assignment._id, attachment._id);
      const link = document.createElement("a");
      link.href = response.downloadUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to download this reference file.");
    }
  };

  const todayKey = getTodayKey();

  // Dashboard statistics use date-only calendar comparisons to avoid UTC shifts.
  const stats = useMemo(() => {
    const pending = assignments.filter((assignment) => assignment.status === "Pending");
    return {
      total: assignments.length,
      pending: pending.length,
      completed: assignments.filter((assignment) => assignment.status === "Completed").length,
      overdue: pending.filter((assignment) => getDueCategory(assignment, todayKey) === "Overdue").length,
      dueToday: pending.filter((assignment) => getDueCategory(assignment, todayKey) === "Due Today").length,
      upcoming: pending.filter((assignment) => getDueCategory(assignment, todayKey) === "Upcoming").length,
    };
  }, [assignments, todayKey]);

  // Search and filter
 const filteredAssignments = useMemo(() => {
  return assignments.filter((assignment) => {
    const matchesSearch =
      assignment.title.toLowerCase().includes(search.toLowerCase()) ||
      assignment.subject.toLowerCase().includes(search.toLowerCase());

    const matchesFilter =
      filter === "All" || assignment.status === filter;

    const matchesPage =
      activePage === "completed"
        ? assignment.status === "Completed"
        : true;

    return matchesSearch && matchesFilter && matchesPage;
  }).sort((first, second) => {
    const firstPending = first.status === "Pending";
    const secondPending = second.status === "Pending";
    if (firstPending !== secondPending) return firstPending ? -1 : 1;
    if (!firstPending) return 0;
    return getDateKey(first.dueDate).localeCompare(getDateKey(second.dueDate));
  });
}, [assignments, search, filter, activePage]);

  // Open edit form
  const openEditForm = (assignment) => {
    setEditingId(assignment._id);
    setForm({
      title: assignment.title,
      subject: assignment.subject,
      dueDate: assignment.dueDate.slice(0, 10),
    });
    setShowForm(true);
  };

  // Save assignment
  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      setError("");

      if (editingId) {
        await updateAssignment(editingId, form);
      } else {
        await createAssignment(form);
      }

      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);

      await fetchAssignments();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to save assignment."
      );
    } finally {
      setSaving(false);
    }
  };

  // Delete assignment
  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this assignment?"
    );

    if (!confirmed) return;

    try {
      setError("");
      await deleteAssignment(id);
      await fetchAssignments();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to delete assignment."
      );
    }
  };
  // Mark assignment as completed or pending
const handleToggleComplete = async (assignment) => {
  try {
    setError("");

    const newStatus =
      assignment.status === "Completed"
        ? "Pending"
        : "Completed";

    await updateAssignment(assignment._id, {
      status: newStatus,
    });

    await fetchAssignments();

  } catch (err) {
    setError(
      err.response?.data?.message ||
      "Unable to update assignment status."
    );
  }
};

  // Format date
  const formatDate = (date) => {
    const dateKey = getDateKey(date);
    if (!dateKey) return "—";
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const handleLogout = async () => {
    try {
      await logout();
      setAssignments([]);
      setClassrooms([]);
      setStudentClassrooms([]);
      setSelectedClassroom(null);
      setStudentsClassroom(null);
      setShowClassroomForm(false);
      setShowForm(false);
      setUser(null);
      setError("");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to sign out. Please try again.");
    }
  };

  if (authChecking) {
    return <main className="auth-page"><div className="auth-loading">Loading your secure workspace…</div></main>;
  }

  if (!user) {
    return <AuthScreen onAuthenticated={(authenticatedUser) => { setAuthError(""); setUser(authenticatedUser); }} connectionError={authError} />;
  }

  return (
    <div className="app-container">

      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <GraduationCap size={25} />
          </div>
          <div>
            <h2>AssignmentHub</h2>
            <span>Student workspace</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <button
            className={activePage === "dashboard" ? "active" : ""}
            onClick={() => setActivePage("dashboard")}
          >
            <BookOpen size={18} /> Dashboard
          </button>
          <button
            className={activePage === "assignments" ? "active" : ""}
            onClick={() => setActivePage("assignments")}
          >
            <ClipboardList size={18} /> My Assignments
          </button>
          <button
            className={activePage === "completed" ? "active" : ""}
            onClick={() => setActivePage("completed")}
          >
            <CheckCircle2 size={18} /> Completed Assignments
          </button>
          {user.role === "Teacher" ? (
            <button
              className={activePage === "teacher-classrooms" ? "active" : ""}
              onClick={() => setActivePage("teacher-classrooms")}
            >
              <School size={18} /> My Classrooms
            </button>
          ) : (
            <>
              <button
                className={activePage === "my-classrooms" ? "active" : ""}
                onClick={() => { setSelectedClassroom(null); setActivePage("my-classrooms"); }}
              >
                <School size={18} /> My Classrooms
              </button>
              <button
                className={activePage === "join-classroom" ? "active" : ""}
                onClick={() => { setJoinMessage(null); setActivePage("join-classroom"); }}
              >
                <KeyRound size={18} /> Join Classroom
              </button>
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="profile-avatar">R</div>
          <div>
            <strong>{user.name}</strong>
            <span>AssignmentHub</span>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content">

        <header className="topbar">
          <div>
           <h1>
  {activePage === "dashboard" && user.role === "Teacher"
    ? "Teacher Dashboard"
    : activePage === "dashboard"
    ? "Dashboard"
    : activePage === "assignments"
    ? "My Assignments"
    : activePage === "completed"
    ? "Completed Assignments"
    : activePage === "join-classroom"
    ? "Join Classroom"
    : "My Classrooms"}
</h1>

<p>
  {activePage === "dashboard" && user.role === "Teacher"
    ? "Manage your classrooms and teaching workload."
    : activePage === "dashboard"
    ? "Your academic progress at a glance."
    : activePage === "assignments"
    ? "View and manage all your assignments."
    : activePage === "completed"
    ? "Track your successfully completed assignments."
    : activePage === "join-classroom"
    ? "Enter the code shared by your teacher to join a classroom."
    : "View your enrolled classrooms."}
</p>
          </div>

          <div className="topbar-actions">
            <span className="role-pill">{user.role}</span>
            <button className="logout-btn" onClick={handleLogout}>Log out</button>
            {user.role === "Teacher" && ["dashboard", "teacher-classrooms"].includes(activePage) && (
              <button className="secondary-btn" onClick={openCreateClassroom}>
                <Plus size={18} /> New Classroom
              </button>
            )}
            <button className="primary-btn" onClick={openCreateForm}>
              <Plus size={18} />
              New Assignment
            </button>
          </div>
        </header>

        {/* Error message */}
        {error && (
          <div className="error-message">
            {error}
            <button onClick={() => setError("")}>
              <X size={16} />
            </button>
          </div>
        )}

        {/* Statistics */}
        {activePage === "dashboard" && (
        <section className="stats-grid">

          <div className="stat-card">
            <div className="stat-icon blue">
              <BookOpen size={22} />
            </div>
            <p>Total Assignments</p>
            <h2>{stats.total}</h2>
            <span>All your assignments</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon orange">
              <Clock3 size={22} />
            </div>
            <p>Pending</p>
            <h2>{stats.pending}</h2>
            <span>Waiting to be completed</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon green">
              <CheckCircle2 size={22} />
            </div>
            <p>Completed</p>
            <h2>{stats.completed}</h2>
            <span>Successfully completed</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon red">
              <Clock3 size={22} />
            </div>
            <p>Overdue</p>
            <h2>{stats.overdue}</h2>
            <span>Past due and pending</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon orange">
              <CalendarDays size={22} />
            </div>
            <p>Due Today</p>
            <h2>{stats.dueToday}</h2>
            <span>Pending assignments</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon purple">
              <CalendarDays size={22} />
            </div>
            <p>Upcoming</p>
            <h2>{stats.upcoming}</h2>
            <span>Due after today</span>
          </div>

        </section>
)}
        {user.role === "Teacher" && ["dashboard", "teacher-classrooms"].includes(activePage) && (
          <section className="classrooms-section">
            <div className="section-heading classroom-section-heading">
              <div>
                <h2>My Classrooms</h2>
                <p>Create and manage your teaching classrooms.</p>
              </div>
              <button className="primary-btn" onClick={openCreateClassroom}>
                <Plus size={17} /> Create Classroom
              </button>
            </div>

            {showClassroomForm && (
              <form className="classroom-form" onSubmit={handleClassroomSubmit}>
                <h3>{editingClassroomId ? "Edit Classroom" : "Create Classroom"}</h3>
                <div className="classroom-form-grid">
                  <label>Classroom name<input value={classroomForm.name} maxLength={100} onChange={(event) => setClassroomForm({ ...classroomForm, name: event.target.value })} required /></label>
                  <label>Subject<input value={classroomForm.subject} maxLength={100} onChange={(event) => setClassroomForm({ ...classroomForm, subject: event.target.value })} required /></label>
                  <label>Department<input value={classroomForm.department} maxLength={120} onChange={(event) => setClassroomForm({ ...classroomForm, department: event.target.value })} /></label>
                  <label>Semester<input value={classroomForm.semester} maxLength={80} onChange={(event) => setClassroomForm({ ...classroomForm, semester: event.target.value })} /></label>
                  <label className="classroom-description-field">Description<textarea value={classroomForm.description} maxLength={1000} rows={3} onChange={(event) => setClassroomForm({ ...classroomForm, description: event.target.value })} /></label>
                </div>
                <div className="form-actions">
                  <button type="button" className="secondary-btn" onClick={() => setShowClassroomForm(false)}>Cancel</button>
                  <button type="submit" className="primary-btn" disabled={classroomSaving}>{classroomSaving ? "Saving…" : editingClassroomId ? "Save Changes" : "Create Classroom"}</button>
                </div>
              </form>
            )}

            {classroomsLoading ? (
              <div className="classroom-empty-state"><RefreshCw className="loading-icon" size={28} /><p>Loading classrooms…</p></div>
            ) : classrooms.length === 0 ? (
              <div className="classroom-empty-state">
                <School size={38} />
                <h3>No classrooms yet</h3>
                <p>Create a classroom to get started. A unique class code will be generated for you.</p>
                <button className="primary-btn" onClick={openCreateClassroom}><Plus size={17} /> Create your first classroom</button>
              </div>
            ) : (
              <div className="classroom-grid">
                {classrooms.map((classroom) => (
                  <article className={`classroom-card${classroom.isActive ? "" : " classroom-inactive"}`} key={classroom._id}>
                    <div className="classroom-card-heading">
                      <div className="classroom-card-icon"><School size={20} /></div>
                      <span className={`classroom-status ${classroom.isActive ? "active" : "inactive"}`}>{classroom.isActive ? "Active" : "Inactive"}</span>
                    </div>
                    <h3>{classroom.name}</h3>
                    <p className="classroom-subject">{classroom.subject}</p>
                    <div className="classroom-meta">
                      {classroom.department && <span>{classroom.department}</span>}
                      <span>{classroom.semester || "Semester not set"}</span>
                      <span className="student-count"><Users size={13} /> {classroom.studentCount || 0} students</span>
                    </div>
                    {classroom.description && <p className="classroom-description">{classroom.description}</p>}
                    <div className="class-code-row">
                      <div><small>CLASS CODE</small><strong>{classroom.classCode}</strong></div>
                      <button className="icon-action" title="Copy class code" onClick={() => handleCopyClassCode(classroom)}><Copy size={16} /></button>
                      <span className="copy-feedback" aria-live="polite">{copiedClassroomId === classroom._id ? "Copied" : ""}</span>
                    </div>
                    <div className="classroom-actions">
                      <button className="classroom-action-btn" onClick={() => openEditClassroom(classroom)}><Pencil size={15} /> Edit</button>
                      <button className="classroom-action-btn" onClick={() => openTeacherStudentList(classroom)}><Users size={15} /> View students</button>
                      <button className="classroom-action-btn" onClick={() => openTeacherClassroom(classroom)}><ClipboardList size={15} /> Assignments</button>
                      <button className="classroom-action-btn" onClick={() => handleRegenerateClassCode(classroom)}><RefreshCw size={15} /> Regenerate code</button>
                      <button className="classroom-action-btn deactivate-action" disabled={!classroom.isActive} onClick={() => handleDeactivateClassroom(classroom)}><X size={15} /> Deactivate</button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {selectedTeacherClassroom && (
              <section className="classroom-assignment-panel">
                <div className="section-heading classroom-assignment-heading">
                  <div><h3>{selectedTeacherClassroom.name} · Assignments</h3><p>Create drafts, publish assignments and manage reference files.</p></div>
                  <div className="classroom-panel-actions">
                    <button className="primary-btn" onClick={openCreateClassroomAssignment}><Plus size={16} /> Create Assignment</button>
                    <button className="secondary-btn" onClick={() => { setSelectedTeacherClassroom(null); setTeacherClassroomAssignments([]); setShowClassroomAssignmentForm(false); }}>Close</button>
                  </div>
                </div>

                {showClassroomAssignmentForm && (
                  <form className="classroom-assignment-form" onSubmit={(event) => { event.preventDefault(); handleClassroomAssignmentSubmit(false); }}>
                    <h4>{editingClassroomAssignment ? "Edit Assignment" : "Create Assignment"}</h4>
                    <label>Assignment title<input value={classroomAssignmentForm.title} maxLength={160} onChange={(event) => setClassroomAssignmentForm({ ...classroomAssignmentForm, title: event.target.value })} required /></label>
                    <label>Instructions<textarea value={classroomAssignmentForm.instructions} maxLength={10000} rows={4} onChange={(event) => setClassroomAssignmentForm({ ...classroomAssignmentForm, instructions: event.target.value })} /></label>
                    <label>Due date<input type="date" value={classroomAssignmentForm.dueDate} onChange={(event) => setClassroomAssignmentForm({ ...classroomAssignmentForm, dueDate: event.target.value })} required /></label>
                    <label>Reference attachments (PDF, DOC, DOCX, PPT, PPTX; up to 5 files)<input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx" multiple onChange={(event) => {
                      const picked = Array.from(event.target.files || []);
                      const retained = (editingClassroomAssignment?.attachments?.length || 0) - removedAttachmentIds.length;
                      if (retained + assignmentFiles.length + picked.length > 5) setError("An assignment can have no more than 5 attachments.");
                      else setAssignmentFiles([...assignmentFiles, ...picked]);
                      event.target.value = "";
                    }} /></label>

                    {editingClassroomAssignment?.attachments?.length > 0 && (
                      <div className="assignment-file-list">
                        <strong>Existing attachments</strong>
                        {editingClassroomAssignment.attachments.map((attachment) => (
                          <div className={`assignment-file-row${removedAttachmentIds.includes(attachment._id) ? " file-marked-remove" : ""}`} key={attachment._id}>
                            <span>{attachment.originalFilename} · {formatFileSize(attachment.fileSize)}</span>
                            <button type="button" className="file-remove-btn" onClick={() => setRemovedAttachmentIds(removedAttachmentIds.includes(attachment._id) ? removedAttachmentIds.filter((id) => id !== attachment._id) : [...removedAttachmentIds, attachment._id])}>
                              {removedAttachmentIds.includes(attachment._id) ? "Keep" : "Remove"}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {assignmentFiles.length > 0 && (
                      <div className="assignment-file-list">
                        <strong>Selected files</strong>
                        {assignmentFiles.map((file, index) => (
                          <div className="assignment-file-row" key={`${file.name}-${file.lastModified}-${index}`}>
                            <span>{file.name} · {formatFileSize(file.size)}</span>
                            <button type="button" className="file-remove-btn" onClick={() => setAssignmentFiles(assignmentFiles.filter((_, fileIndex) => fileIndex !== index))}>Remove</button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="form-actions">
                      <button type="button" className="secondary-btn" onClick={() => setShowClassroomAssignmentForm(false)}>Cancel</button>
                      <button type="submit" className="secondary-btn" disabled={classroomAssignmentSaving}>{classroomAssignmentSaving ? "Saving…" : editingClassroomAssignment ? "Save Changes" : "Save Draft"}</button>
                      {(!editingClassroomAssignment || editingClassroomAssignment.status === "Draft") && (
                        <button type="button" className="primary-btn" disabled={classroomAssignmentSaving} onClick={() => handleClassroomAssignmentSubmit(true)}>{classroomAssignmentSaving ? "Saving…" : "Publish Assignment"}</button>
                      )}
                    </div>
                  </form>
                )}

                {teacherAssignmentsLoading ? (
                  <div className="classroom-empty-state"><RefreshCw className="loading-icon" size={25} /><p>Loading assignments…</p></div>
                ) : teacherClassroomAssignments.length === 0 ? (
                  <div className="classroom-empty-state compact-empty"><ClipboardList size={30} /><p>No classroom assignments yet. Create a draft or publish one for enrolled students.</p></div>
                ) : (
                  <>
                    {["Published", "Draft"].map((status) => {
                      const items = teacherClassroomAssignments.filter((assignment) => assignment.status === status);
                      return (
                        <div className="assignment-status-group" key={status}>
                          <h4>{status} <span>{items.length}</span></h4>
                          {items.length === 0 ? <p className="assignment-group-empty">No {status.toLowerCase()} assignments.</p> : (
                            <div className="classroom-assignment-grid">
                              {items.map((assignment) => (
                                <article className="classroom-assignment-card" key={assignment._id}>
                                  <div className="classroom-assignment-card-top"><span className={`assignment-state ${status.toLowerCase()}`}>{status}</span><span>Due {formatDate(assignment.dueDate)}</span></div>
                                  <h5>{assignment.title}</h5>
                                  {assignment.instructions && <p>{assignment.instructions}</p>}
                                  {assignment.attachments?.length > 0 && <div className="assignment-attachments"><strong>Reference files</strong>{assignment.attachments.map((attachment) => <button key={attachment._id} onClick={() => handleDownloadClassroomAttachment(selectedTeacherClassroom._id, assignment, attachment)}><span>{attachment.originalFilename}</span><small>{formatFileSize(attachment.fileSize)}</small></button>)}</div>}
                                  <div className="classroom-assignment-card-actions">
                                    <button className="classroom-action-btn" onClick={() => openEditClassroomAssignment(assignment)}><Pencil size={14} /> Edit</button>
                                    {assignment.status === "Draft" && <button className="classroom-action-btn" onClick={() => handlePublishClassroomAssignment(assignment)}>Publish</button>}
                                    <button className="classroom-action-btn deactivate-action" onClick={() => handleDeleteClassroomAssignment(assignment)}><Trash2 size={14} /> Delete</button>
                                  </div>
                                </article>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
              </section>
            )}

            {studentsClassroom && (
              <section className="classroom-roster">
                <div className="section-heading">
                  <div><h3>Students in {studentsClassroom.name}</h3><p>{teacherStudents.length} active students</p></div>
                  <button className="secondary-btn" onClick={() => { setStudentsClassroom(null); setTeacherStudents([]); }}>Close list</button>
                </div>
                {teacherStudentsLoading ? (
                  <div className="empty-state"><RefreshCw className="loading-icon" size={25} /><p>Loading students…</p></div>
                ) : teacherStudents.length === 0 ? (
                  <div className="classroom-empty-state compact-empty"><Users size={30} /><p>No students have joined this classroom yet.</p></div>
                ) : (
                  <ul className="student-roster-list">
                    {teacherStudents.map((student) => (
                      <li key={student.membershipId}>
                        <div className="student-roster-avatar">{student.name.charAt(0).toUpperCase()}</div>
                        <div className="student-roster-info"><strong>{student.name}</strong><span>Joined {formatDate(student.joinedAt)}</span></div>
                        <button className="remove-student-btn" onClick={() => handleRemoveStudent(student)}>Remove</button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </section>
        )}
        {user.role === "Student" && activePage === "join-classroom" && (
          <section className="join-classroom-panel">
            <div className="join-classroom-icon"><KeyRound size={23} /></div>
            <h2>Join a classroom</h2>
            <p>Ask your teacher for the unique class code.</p>
            <form onSubmit={handleJoinClassroom}>
              <label htmlFor="join-class-code">Class code</label>
              <input
                id="join-class-code"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                placeholder="Enter 10-character code"
                minLength={10}
                maxLength={10}
                autoCapitalize="characters"
                autoComplete="off"
                required
              />
              <button className="primary-btn" type="submit" disabled={joiningClassroom || joinCode.trim().length !== 10}>
                {joiningClassroom ? "Joining…" : "Join Classroom"}
              </button>
            </form>
            {joinMessage && <div className={`join-message ${joinMessage.type}`} role="status">{joinMessage.text}</div>}
          </section>
        )}
        {user.role === "Student" && activePage === "my-classrooms" && (
          <section className="student-classrooms-section">
            {selectedClassroom ? (
              <article className="student-classroom-detail">
                <button className="secondary-btn" onClick={() => setSelectedClassroom(null)}>← My Classrooms</button>
                {classroomDetailLoading ? <div className="empty-state"><RefreshCw className="loading-icon" size={25} /><p>Loading classroom…</p></div> : (
                  <>
                    <div className="student-detail-title"><div className="classroom-card-icon"><School size={22} /></div><span className={`classroom-status ${selectedClassroom.isActive ? "active" : "inactive"}`}>{selectedClassroom.isActive ? "Active" : "Inactive"}</span></div>
                    <h2>{selectedClassroom.name}</h2>
                    <p className="classroom-subject">{selectedClassroom.subject}</p>
                    <div className="classroom-meta">
                      {selectedClassroom.department && <span>{selectedClassroom.department}</span>}
                      <span>{selectedClassroom.semester || "Semester not set"}</span>
                    </div>
                    <p className="student-teacher-name">Teacher: {selectedClassroom.teacher?.name || "Teacher unavailable"}</p>
                    {selectedClassroom.description && <p className="classroom-description">{selectedClassroom.description}</p>}
                    <section className="student-classroom-assignments">
                      <h3>Classroom assignments</h3>
                      {studentAssignmentsLoading ? (
                        <div className="empty-state"><RefreshCw className="loading-icon" size={24} /><p>Loading published assignments…</p></div>
                      ) : studentClassroomAssignments.length === 0 ? (
                        <p className="assignment-group-empty">No published assignments yet.</p>
                      ) : (
                        <div className="student-assignment-list">
                          {studentClassroomAssignments.map((assignment) => (
                            <article className="student-assignment-card" key={assignment._id}>
                              <div className="classroom-assignment-card-top"><span className="assignment-state published">Published</span><span>Due {formatDate(assignment.dueDate)}</span></div>
                              <h4>{assignment.title}</h4>
                              {assignment.instructions && <p>{assignment.instructions}</p>}
                              <p className="student-teacher-name">Teacher: {selectedClassroom.teacher?.name || "Teacher unavailable"}</p>
                              {assignment.attachments?.length > 0 && (
                                <div className="assignment-attachments">
                                  <strong>Reference files</strong>
                                  {assignment.attachments.map((attachment) => (
                                    <button key={attachment._id} onClick={() => handleDownloadClassroomAttachment(selectedClassroom.id || selectedClassroom._id, assignment, attachment)}>
                                      <span>{attachment.originalFilename}</span><small>{formatFileSize(attachment.fileSize)}</small>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </article>
                          ))}
                        </div>
                      )}
                    </section>
                  </>
                )}
              </article>
            ) : studentClassroomsLoading ? (
              <div className="classroom-empty-state"><RefreshCw className="loading-icon" size={28} /><p>Loading your classrooms…</p></div>
            ) : studentClassrooms.length === 0 ? (
              <div className="classroom-empty-state">
                <School size={38} />
                <h3>You haven’t joined a classroom yet</h3>
                <p>Use the class code from your teacher to join a classroom.</p>
                <button className="primary-btn" onClick={() => setActivePage("join-classroom")}><KeyRound size={16} /> Join Classroom</button>
              </div>
            ) : (
              <div className="classroom-grid">
                {studentClassrooms.map((membership) => {
                  const classroom = membership.classroom;
                  return (
                    <article className="student-classroom-card" key={membership.membershipId}>
                      <div className="classroom-card-heading"><div className="classroom-card-icon"><School size={20} /></div><span className={`classroom-status ${classroom.isActive ? "active" : "inactive"}`}>{classroom.isActive ? "Active" : "Inactive"}</span></div>
                      <h3>{classroom.name}</h3>
                      <p className="classroom-subject">{classroom.subject}</p>
                      <div className="classroom-meta">
                        {classroom.department && <span>{classroom.department}</span>}
                        <span>{classroom.semester || "Semester not set"}</span>
                      </div>
                      <p className="student-teacher-name">Teacher: {classroom.teacher?.name || "Teacher unavailable"}</p>
                      <button className="secondary-btn" onClick={() => openStudentClassroom(classroom.id)}>View classroom</button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {/* Assignment form */}
        {showForm && (
          <section className="form-card">
            <div className="form-heading">
              <div>
                <h2>
                  {editingId ? "Edit Assignment" : "Create Assignment"}
                </h2>
                <p>Enter your assignment details below.</p>
              </div>

              <button
                className="close-btn"
                onClick={() => setShowForm(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-grid">

                <label>
                  Assignment Title
                  <input
                    type="text"
                    placeholder="Enter assignment title"
                    value={form.title}
                    onChange={(e) =>
                      setForm({ ...form, title: e.target.value })
                    }
                    required
                  />
                </label>

                <label>
                  Subject
                  <input
                    type="text"
                    placeholder="Enter subject name"
                    value={form.subject}
                    onChange={(e) =>
                      setForm({ ...form, subject: e.target.value })
                    }
                    required
                  />
                </label>

                <label>
                  Due Date
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) =>
                      setForm({ ...form, dueDate: e.target.value })
                    }
                    required
                  />
                </label>

              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Assignment"
                    : "Create Assignment"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Assignments section */}
        {["assignments", "completed"].includes(activePage) && (
        <section className="assignments-section" id="assignments">

          <div className="section-heading">
            <div>
              <h2>{activePage === "completed" ? "Completed Assignments" : "My Assignments"}</h2>
              <p>{activePage === "completed" ? "Track your successfully completed assignments." : "View and manage all your assignments."}</p>
            </div>

            <button
              className="refresh-btn"
              onClick={fetchAssignments}
              title="Refresh assignments"
            >
              <RefreshCw size={18} />
            </button>
          </div>

          {/* Search and filter */}
          <div className="toolbar">

            <div className="search-box">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search assignments or subjects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="All">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
            </select>

          </div>

          {/* Assignment list */}
          {loading ? (
            <div className="empty-state">
              <RefreshCw className="loading-icon" size={28} />
              <p>Loading assignments...</p>
            </div>
          ) : filteredAssignments.length === 0 ? (
            <div className="empty-state">
              <ClipboardList size={42} />
              <h3>No assignments found</h3>
              <p>
                {search || filter !== "All"
                  ? "Try changing your search or filter."
                  : "Click New Assignment to add your first assignment."}
              </p>
              {!search && filter === "All" && (
                <button className="primary-btn" onClick={openCreateForm}>
                  <Plus size={17} />
                  Add Assignment
                </button>
              )}
            </div>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>ASSIGNMENT</th>
                    <th>SUBJECT</th>
                    <th>DUE DATE</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredAssignments.map((assignment) => (
                    <tr key={assignment._id}>
                      <td>
                        <strong>{assignment.title}</strong>
                      </td>

                      <td>{assignment.subject}</td>

                      <td>
                        {formatDate(assignment.dueDate)}
                        {getDueCategory(assignment, todayKey) && (
                          <span className={`due-badge ${getDueCategory(assignment, todayKey).toLowerCase().replace(" ", "-")}`}>
                            {getDueCategory(assignment, todayKey)}
                          </span>
                        )}
                      </td>

                      <td>
                        <span
                          className={`status-badge ${
                            assignment.status === "Completed"
                              ? "completed"
                              : "pending"
                          }`}
                        >
                          {assignment.status}
                        </span>
                      </td>

                      <td>
                        <div className="action-buttons">
                          <button
   className="complete-btn"
  title="Mark as Completed"
  onClick={() => handleToggleComplete(assignment)}
>
  <CheckCircle2 size={17} />
</button>
                          <button
                            className="edit-btn"
                            title="Edit"
                            onClick={() => openEditForm(assignment)}
                          >
                            <Pencil size={17} />
                          </button>

                          <button
                            className="delete-btn"
                            title="Delete"
                            onClick={() => handleDelete(assignment._id)}
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </section>
)}
        <footer className="footer">
          AssignmentHub © 2026 · Student Assignment Management
        </footer>

      </main>
    </div>
  );
}

export default App;
