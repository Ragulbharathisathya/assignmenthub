
import axios from "axios";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5050/api",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

const SESSION_REQUEST_TIMEOUT_MS = 10000;

let csrfToken = "";
let csrfPromise;

API.interceptors.request.use((config) => {
  if (!["get", "head", "options"].includes(config.method?.toLowerCase()) && csrfToken) {
    config.headers["X-CSRF-Token"] = csrfToken;
  }
  return config;
});

export const initializeCsrf = () => {
  if (csrfToken) return Promise.resolve();
  if (!csrfPromise) {
    csrfPromise = API.get("/auth/csrf", { timeout: SESSION_REQUEST_TIMEOUT_MS })
      .then((response) => { csrfToken = response.data.csrfToken; })
      .finally(() => { csrfPromise = undefined; });
  }
  return csrfPromise;
};

export const getCurrentUser = async () => {
  const response = await API.get("/auth/me", { timeout: SESSION_REQUEST_TIMEOUT_MS });
  return response.data.user;
};

export const login = async (credentials) => {
  if (!csrfToken) await initializeCsrf();
  const response = await API.post("/auth/login", credentials);
  return response.data.user;
};

export const register = async (details) => {
  if (!csrfToken) await initializeCsrf();
  const response = await API.post("/auth/register", details);
  return response.data.user;
};

export const logout = async () => {
  if (!csrfToken) await initializeCsrf();
  await API.post("/auth/logout");
};

export const getAssignments = async () => {
  const response = await API.get("/assignments");
  return response.data;
};

export const createAssignment = async (assignment) => {
  const response = await API.post("/assignments", assignment);
  return response.data;
};

export const updateAssignment = async (id, assignment) => {
  const response = await API.put(`/assignments/${id}`, assignment);
  return response.data;
};

export const deleteAssignment = async (id) => {
  const response = await API.delete(`/assignments/${id}`);
  return response.data;
};

export const getClassrooms = async () => {
  const response = await API.get("/classrooms");
  return response.data;
};

export const createClassroom = async (classroom) => {
  const response = await API.post("/classrooms", classroom);
  return response.data;
};

export const updateClassroom = async (id, classroom) => {
  const response = await API.put(`/classrooms/${id}`, classroom);
  return response.data;
};

export const regenerateClassroomCode = async (id) => {
  const response = await API.post(`/classrooms/${id}/regenerate-code`);
  return response.data;
};

export const deactivateClassroom = async (id) => {
  const response = await API.patch(`/classrooms/${id}/deactivate`);
  return response.data;
};

export const joinClassroom = async (code) => {
  const response = await API.post("/classrooms/join", { code });
  return response.data;
};

export const getMyClassrooms = async () => {
  const response = await API.get("/classrooms/my-classrooms");
  return response.data;
};

export const getClassroom = async (id) => {
  const response = await API.get(`/classrooms/${id}`);
  return response.data;
};

export const getClassroomStudents = async (id) => {
  const response = await API.get(`/classrooms/${id}/students`);
  return response.data;
};

export const removeClassroomStudent = async (classroomId, studentId) => {
  const response = await API.delete(`/classrooms/${classroomId}/students/${studentId}`);
  return response.data;
};

const classroomAssignmentPayload = (fields, files = [], removeAttachmentIds) => {
  if (files.length === 0) {
    return removeAttachmentIds === undefined ? { ...fields } : { ...fields, removeAttachmentIds };
  }
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => formData.append(key, value));
  if (removeAttachmentIds !== undefined) formData.append("removeAttachmentIds", JSON.stringify(removeAttachmentIds));
  files.forEach((file) => formData.append("attachments", file));
  return formData;
};

const classroomAssignmentConfig = (files) => files.length
  ? { headers: { "Content-Type": "multipart/form-data" } }
  : undefined;

export const getClassroomAssignments = async (classroomId) => {
  const response = await API.get(`/classrooms/${classroomId}/assignments`);
  return response.data;
};

export const createClassroomAssignment = async (classroomId, fields, files = []) => {
  const response = await API.post(
    `/classrooms/${classroomId}/assignments`,
    classroomAssignmentPayload(fields, files),
    classroomAssignmentConfig(files),
  );
  return response.data;
};

export const updateClassroomAssignment = async (classroomId, assignmentId, fields, files = [], removeAttachmentIds = []) => {
  const response = await API.put(
    `/classrooms/${classroomId}/assignments/${assignmentId}`,
    classroomAssignmentPayload(fields, files, removeAttachmentIds),
    classroomAssignmentConfig(files),
  );
  return response.data;
};

export const publishClassroomAssignment = async (classroomId, assignmentId) => {
  const response = await API.patch(`/classrooms/${classroomId}/assignments/${assignmentId}/publish`);
  return response.data;
};

export const deleteClassroomAssignment = async (classroomId, assignmentId) => {
  const response = await API.delete(`/classrooms/${classroomId}/assignments/${assignmentId}`);
  return response.data;
};

export const getClassroomAttachmentDownload = async (classroomId, assignmentId, attachmentId) => {
  const response = await API.get(`/classrooms/${classroomId}/assignments/${assignmentId}/attachments/${attachmentId}`);
  return response.data;
};

export default API;
