import express from "express";
import { loginAdmin, getAdminMe } from "../AdminControllers/adminAuthController.js";
import {
  getDashboardStats,
  getRecentActivity,
  refreshDashboard,
  getDoctors,
  getDoctorById,
  getPatients,
  getAppointments,
  getConsultations,
  getMessages,
  getReviews,
  getVerifications,
  getVerifiedDoctors,
  getVerificationStats,
  getVerificationById,
  reviewVerification,
  getVerificationFile,
  updatePatientStatus,
} from "../AdminControllers/adminController.js";
import { protectAdmin, authorize } from "../middleware/authMiddleware.js";
import { PERMISSIONS } from "../constants/roles.js";

const router = express.Router();

router.post("/login", loginAdmin);
router.get("/me", protectAdmin, getAdminMe);

router.get("/dashboard/stats", protectAdmin, getDashboardStats);
router.get("/dashboard/activity", protectAdmin, getRecentActivity);
router.get("/dashboard/refresh", protectAdmin, refreshDashboard);

router.get("/doctors", protectAdmin, getDoctors);
router.get("/doctors/:id", protectAdmin, getDoctorById);
router.get("/patients", protectAdmin, getPatients);
router.patch("/patients/:id/status", protectAdmin, updatePatientStatus);
router.get("/appointments", protectAdmin, getAppointments);
router.get("/consultations", protectAdmin, getConsultations);
router.get("/messages", protectAdmin, getMessages);
router.get("/reviews", protectAdmin, getReviews);

router.get(
  "/verifications/file/:fileId",
  protectAdmin,
  authorize(PERMISSIONS.VERIFICATION_READ),
  getVerificationFile
);
router.get(
  "/verifications/stats",
  protectAdmin,
  authorize(PERMISSIONS.VERIFICATION_READ),
  getVerificationStats
);
router.get(
  "/verifications/verified",
  protectAdmin,
  authorize(PERMISSIONS.VERIFICATION_READ),
  getVerifiedDoctors
);
router.get(
  "/verifications",
  protectAdmin,
  authorize(PERMISSIONS.VERIFICATION_READ),
  getVerifications
);
router.get(
  "/verifications/:id",
  protectAdmin,
  authorize(PERMISSIONS.VERIFICATION_READ),
  getVerificationById
);
router.patch(
  "/verifications/:id",
  protectAdmin,
  authorize(PERMISSIONS.VERIFICATION_WRITE),
  reviewVerification
);

export default router;
