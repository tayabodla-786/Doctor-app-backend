import User from "../models/User.js";
import { streamStoredFile } from "../utils/gridfs.js";
import DocProfile from "../models/DocProfile.js";
import DocVerification from "../models/DocVerification.js";
import Appointment from "../models/Appointment.js";
import Call from "../models/Call.js";
import Message from "../models/Message.js";
import { ROLES } from "../constants/roles.js";

const mapDocField = (doc) => {
  if (!doc) return null;
  return {
    gridId: doc.gridId ? String(doc.gridId) : undefined,
    filename: doc.filename,
    originalName: doc.originalName,
    contentType: doc.contentType,
  };
};

const mapVerification = (record) => {
  const user = record.user;
  const profile = record.profile;

  return {
    id: record._id,
    userId: user?._id,
    doctorName: user?.name || "Unknown Doctor",
    email: user?.email || "",
    phone: user?.phone || "",
    specialty: profile?.specialty || user?.specialty || "",
    degree: profile?.degree || "",
    experience: profile?.experience || "",
    hospitalName: profile?.hospitalName || "",
    licenseId: profile?.licenseId || "",
    status: record.status,
    remarks: record.remarks || "",
    submittedAt: record.submittedAt,
    reviewedAt: record.reviewedAt,
    reviewedByName: record.reviewedByName || record.reviewedBy?.name || "",
    documents: {
      degreeCertificate: mapDocField(record.degreeCertificate),
      medicalLicense: mapDocField(record.medicalLicense),
      cnicProof: mapDocField(record.cnicProof),
    },
  };
};

async function buildDashboardStats() {
  const [
    totalDoctors,
    totalPatients,
    totalAppointments,
    pendingVerifications,
    approvedVerifications,
    rejectedVerifications,
    totalConsultations,
    totalMessages,
    totalReviews,
    ongoingConsultations,
  ] = await Promise.all([
    User.countDocuments({ role: ROLES.DOCTOR }),
    User.countDocuments({ role: ROLES.PATIENT }),
    Appointment.countDocuments(),
    DocVerification.countDocuments({ status: "Pending" }),
    DocVerification.countDocuments({ status: "Approved" }),
    DocVerification.countDocuments({ status: "Rejected" }),
    Call.countDocuments(),
    Message.countDocuments({ chatType: "private" }),
    Appointment.countDocuments({ status: "Completed" }),
    Call.countDocuments({ status: { $in: ["initiated", "ringing", "accepted"] } }),
  ]);

  return {
    totalDoctors,
    totalPatients,
    totalAppointments,
    pendingVerifications,
    approvedVerifications,
    rejectedVerifications,
    totalConsultations,
    totalMessages,
    totalReviews,
    ongoingConsultations,
  };
}

async function buildRecentActivities() {
  const activities = [];

  const [appointments, verifications, calls, messages] = await Promise.all([
    Appointment.find()
      .populate("doctor", "name")
      .populate("patient", "name")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    DocVerification.find({ status: "Pending" })
      .populate("user", "name")
      .sort({ submittedAt: -1 })
      .limit(5)
      .lean(),
    Call.find()
      .populate("caller", "name role")
      .populate("callee", "name role")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Message.find({ chatType: "private" })
      .populate("sender", "name role")
      .populate("receiver", "name role")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  for (const item of verifications) {
    activities.push({
      id: `verification-${item._id}`,
      type: "verification",
      title: `Doctor verification pending: ${item.user?.name || "Doctor"}`,
      time: item.submittedAt || item.createdAt,
    });
  }

  for (const item of appointments) {
    activities.push({
      id: `appointment-${item._id}`,
      type: "appointment",
      title: `${item.patient?.name || "Patient"} booked ${item.doctor?.name || "Doctor"}`,
      time: item.createdAt,
    });
  }

  for (const item of calls) {
    activities.push({
      id: `call-${item._id}`,
      type: "consultation",
      title: `${item.caller?.name || "User"} ${item.callType} call with ${item.callee?.name || "User"}`,
      time: item.createdAt,
    });
  }

  for (const item of messages) {
    activities.push({
      id: `message-${item._id}`,
      type: "message",
      title: `${item.sender?.name || "User"} messaged ${item.receiver?.name || "User"}`,
      time: item.createdAt,
    });
  }

  activities.sort((a, b) => new Date(b.time) - new Date(a.time));
  return activities.slice(0, 10);
}

export const getDashboardStats = async (_req, res) => {
  try {
    const stats = await buildDashboardStats();
    res.status(200).json({ success: true, stats });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getRecentActivity = async (_req, res) => {
  try {
    const activities = await buildRecentActivities();
    res.status(200).json({ success: true, activities });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const refreshDashboard = async (_req, res) => {
  try {
    const [stats, activities] = await Promise.all([
      buildDashboardStats(),
      buildRecentActivities(),
    ]);

    res.status(200).json({
      success: true,
      message: "Dashboard refreshed successfully",
      stats,
      activities,
      refreshedAt: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getDoctors = async (req, res) => {
  try {
    const { search = "", status = "" } = req.query;

    const doctors = await User.find({ role: ROLES.DOCTOR })
      .select("name email phone specialty profileImage createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const results = [];

    for (const doctor of doctors) {
      const profile = await DocProfile.findOne({ user: doctor._id }).lean();
      const verification = await DocVerification.findOne({ user: doctor._id }).lean();
      const appointmentCount = await Appointment.countDocuments({ doctor: doctor._id });

      const verificationStatus = verification?.status || "Not Submitted";

      if (status && verificationStatus !== status) continue;

      const haystack = [
        doctor.name,
        doctor.email,
        doctor.phone,
        profile?.specialty,
        profile?.hospitalName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (search && !haystack.includes(String(search).toLowerCase())) continue;

      results.push({
        id: doctor._id,
        name: doctor.name,
        email: doctor.email,
        phone: doctor.phone || "",
        specialty: profile?.specialty || doctor.specialty || "—",
        degree: profile?.degree || "—",
        experience: profile?.experience ? `${profile.experience} yrs` : "—",
        hospitalName: profile?.hospitalName || "—",
        licenseId: profile?.licenseId || "—",
        status: verificationStatus,
        appointments: appointmentCount,
        profileImage: doctor.profileImage || null,
        submittedAt: verification?.submittedAt || null,
        reviewedAt: verification?.reviewedAt || null,
        remarks: verification?.remarks || "",
        verificationId: verification?._id || null,
        documents: verification
          ? {
              degreeCertificate: mapDocField(verification.degreeCertificate),
              medicalLicense: mapDocField(verification.medicalLicense),
              cnicProof: mapDocField(verification.cnicProof),
            }
          : null,
      });
    }

    res.status(200).json({ success: true, count: results.length, doctors: results });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getDoctorById = async (req, res) => {
  try {
    const doctor = await User.findOne({ _id: req.params.id, role: ROLES.DOCTOR })
      .select("name email phone specialty profileImage createdAt")
      .lean();

    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    const profile = await DocProfile.findOne({ user: doctor._id }).lean();
    const verification = await DocVerification.findOne({ user: doctor._id }).lean();
    const appointmentCount = await Appointment.countDocuments({ doctor: doctor._id });

    const verificationStatus = verification?.status || "Not Submitted";

    res.status(200).json({
      success: true,
      doctor: {
        id: doctor._id,
        name: doctor.name,
        email: doctor.email,
        phone: doctor.phone || "",
        specialty: profile?.specialty || doctor.specialty || "—",
        degree: profile?.degree || "—",
        experience: profile?.experience ? `${profile.experience} yrs` : "—",
        hospitalName: profile?.hospitalName || "—",
        licenseId: profile?.licenseId || "—",
        address: profile?.address || "—",
        status: verificationStatus,
        appointments: appointmentCount,
        profileImage: doctor.profileImage || null,
        joinedAt: doctor.createdAt,
        submittedAt: verification?.submittedAt || null,
        reviewedAt: verification?.reviewedAt || null,
        remarks: verification?.remarks || "",
        verificationId: verification?._id || null,
        documents: verification
          ? {
              degreeCertificate: mapDocField(verification.degreeCertificate),
              medicalLicense: mapDocField(verification.medicalLicense),
              cnicProof: mapDocField(verification.cnicProof),
            }
          : null,
        verification: verification
          ? mapVerification({ ...verification, user: doctor, profile })
          : null,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getPatients = async (req, res) => {
  try {
    const { search = "" } = req.query;

    const patients = await User.find({ role: ROLES.PATIENT })
      .select("name email phone profileImage isVerified createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const results = [];

    for (const patient of patients) {
      const appointmentCount = await Appointment.countDocuments({ patient: patient._id });

      const haystack = [patient.name, patient.email, patient.phone]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (search && !haystack.includes(String(search).toLowerCase())) continue;

      results.push({
        id: patient._id,
        name: patient.name,
        email: patient.email,
        phone: patient.phone || "",
        status: patient.isVerified ? "Active" : "Pending",
        appointments: appointmentCount,
        profileImage: patient.profileImage || null,
        joinedAt: patient.createdAt,
      });
    }

    res.status(200).json({ success: true, count: results.length, patients: results });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAppointments = async (req, res) => {
  try {
    const { status = "", search = "" } = req.query;

    const filter = status ? { status } : {};
    const appointments = await Appointment.find(filter)
      .populate("doctor", "name email specialty")
      .populate("patient", "name email phone")
      .sort({ createdAt: -1 })
      .lean();

    const mapped = appointments
      .map((item) => ({
        id: item._id,
        doctorName: item.doctor?.name || "Doctor",
        doctorEmail: item.doctor?.email || "",
        doctorSpecialty: item.doctor?.specialty || "",
        patientName: item.patient?.name || "Patient",
        patientEmail: item.patient?.email || "",
        patientPhone: item.patient?.phone || "",
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        status: item.status,
        reason: item.reason || "",
        createdAt: item.createdAt,
      }))
      .filter((item) => {
        if (!search) return true;
        const haystack = [
          item.doctorName,
          item.patientName,
          item.doctorEmail,
          item.patientEmail,
          item.reason,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(String(search).toLowerCase());
      });

    res.status(200).json({ success: true, count: mapped.length, appointments: mapped });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const mapCallStatus = (status) => {
  if (status === "accepted") return "Ongoing";
  if (status === "ended") return "Completed";
  if (status === "rejected") return "Cancelled";
  return "Scheduled";
};

const formatDuration = (seconds) => {
  if (!seconds || Number.isNaN(seconds)) return "—";
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins} min`;
};

export const getConsultations = async (req, res) => {
  try {
    const { status = "", search = "", type = "" } = req.query;

    const calls = await Call.find()
      .populate("caller", "name email role")
      .populate("callee", "name email role")
      .sort({ createdAt: -1 })
      .lean();

    const results = [];

    for (const call of calls) {
      const caller = call.caller;
      const callee = call.callee;
      const doctor =
        caller?.role === ROLES.DOCTOR
          ? caller
          : callee?.role === ROLES.DOCTOR
            ? callee
            : caller;
      const patient =
        caller?.role === ROLES.PATIENT
          ? caller
          : callee?.role === ROLES.PATIENT
            ? callee
            : callee;

      const profile = doctor?._id
        ? await DocProfile.findOne({ user: doctor._id }).select("specialty").lean()
        : null;

      const mappedStatus = mapCallStatus(call.status);
      const mappedType = call.callType === "video" ? "Video Call" : "Voice Call";

      if (status && mappedStatus !== status) continue;
      if (type && mappedType !== type) continue;

      const haystack = [
        patient?.name,
        doctor?.name,
        profile?.specialty,
        mappedType,
        mappedStatus,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (search && !haystack.includes(String(search).toLowerCase())) continue;

      results.push({
        id: call._id,
        patientName: patient?.name || "Patient",
        doctorName: doctor?.name || "Doctor",
        specialty: profile?.specialty || doctor?.specialty || "General",
        type: mappedType,
        date: call.createdAt,
        time: call.startedAt || call.createdAt,
        duration: formatDuration(call.duration),
        status: mappedStatus,
        roomId: call.roomId,
      });
    }

    res.status(200).json({ success: true, count: results.length, consultations: results });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getMessages = async (req, res) => {
  try {
    const { search = "", chatType = "" } = req.query;
    const filter = chatType ? { chatType } : {};

    const messages = await Message.find(filter)
      .populate("sender", "name email role")
      .populate("receiver", "name email role")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const mapped = messages
      .map((item) => ({
        id: item._id,
        senderName: item.sender?.name || (item.senderModel === "AI" ? "AI Assistant" : "User"),
        senderRole: item.sender?.role || item.senderModel,
        receiverName: item.receiver?.name || "—",
        receiverRole: item.receiver?.role || "—",
        chatType: item.chatType,
        message: item.message || (item.attachment?.url ? "[attachment]" : ""),
        read: item.read,
        createdAt: item.createdAt,
      }))
      .filter((item) => {
        if (!search) return true;
        const haystack = [item.senderName, item.receiverName, item.message, item.chatType]
          .join(" ")
          .toLowerCase();
        return haystack.includes(String(search).toLowerCase());
      });

    res.status(200).json({ success: true, count: mapped.length, messages: mapped });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getReviews = async (req, res) => {
  try {
    const { search = "" } = req.query;

    const completed = await Appointment.find({ status: "Completed" })
      .populate("doctor", "name email specialty")
      .populate("patient", "name email")
      .sort({ updatedAt: -1 })
      .lean();

    const reviews = completed
      .map((item) => ({
        id: item._id,
        patientName: item.patient?.name || "Patient",
        patientEmail: item.patient?.email || "",
        doctorName: item.doctor?.name || "Doctor",
        doctorEmail: item.doctor?.email || "",
        specialty: item.doctor?.specialty || "",
        rating: 5,
        comment: item.reason || "Great consultation experience.",
        date: item.updatedAt || item.createdAt,
      }))
      .filter((item) => {
        if (!search) return true;
        const haystack = [
          item.patientName,
          item.doctorName,
          item.comment,
          item.specialty,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(String(search).toLowerCase());
      });

    res.status(200).json({ success: true, count: reviews.length, reviews });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updatePatientStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const patient = await User.findOne({ _id: req.params.id, role: ROLES.PATIENT });

    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    patient.isVerified = status === "Active";
    await patient.save();

    res.status(200).json({
      success: true,
      message: "Patient status updated",
      patient: {
        id: patient._id,
        name: patient.name,
        email: patient.email,
        status: patient.isVerified ? "Active" : "Blocked",
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getVerificationStats = async (_req, res) => {
  try {
    const [pending, approved, rejected, total] = await Promise.all([
      DocVerification.countDocuments({ status: "Pending" }),
      DocVerification.countDocuments({ status: "Approved" }),
      DocVerification.countDocuments({ status: "Rejected" }),
      DocVerification.countDocuments(),
    ]);

    res.status(200).json({
      success: true,
      stats: { pending, approved, rejected, total },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const buildVerificationList = async ({ status = "", search = "" }) => {
  const filter = status ? { status } : {};
  const sort =
    status === "Approved"
      ? { reviewedAt: -1, submittedAt: -1 }
      : { submittedAt: -1 };

  const records = await DocVerification.find(filter)
    .populate("user", "name email phone specialty profileImage")
    .populate("reviewedBy", "name email")
    .sort(sort)
    .lean();

  const mapped = [];

  for (const record of records) {
    const profile = await DocProfile.findOne({ user: record.user?._id }).lean();
    const item = mapVerification({ ...record, profile });
    item.reviewedByName = record.reviewedBy?.name || "";

    if (search) {
      const haystack = [
        item.doctorName,
        item.email,
        item.phone,
        item.specialty,
        item.hospitalName,
        item.licenseId,
        item.degree,
        item.remarks,
        item.reviewedByName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (!haystack.includes(String(search).toLowerCase())) continue;
    }

    mapped.push(item);
  }

  return mapped;
};

export const getVerifications = async (req, res) => {
  try {
    const { status = "", search = "" } = req.query;
    const verifications = await buildVerificationList({ status, search });

    res.status(200).json({ success: true, count: verifications.length, verifications });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getVerifiedDoctors = async (req, res) => {
  try {
    const { search = "" } = req.query;
    const verifications = await buildVerificationList({ status: "Approved", search });

    res.status(200).json({
      success: true,
      count: verifications.length,
      verifications,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getVerificationById = async (req, res) => {
  try {
    const record = await DocVerification.findById(req.params.id)
      .populate("user", "name email phone specialty profileImage")
      .populate("reviewedBy", "name email")
      .lean();

    if (!record) {
      return res.status(404).json({ success: false, message: "Verification not found" });
    }

    const profile = await DocProfile.findOne({ user: record.user?._id }).lean();

    res.status(200).json({
      success: true,
      verification: mapVerification({ ...record, profile }),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const reviewVerification = async (req, res) => {
  try {
    const { status, remarks = "" } = req.body;

    if (!["Approved", "Rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Approved or Rejected",
      });
    }

    const record = await DocVerification.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ success: false, message: "Verification not found" });
    }

    record.status = status;
    record.remarks = remarks;
    record.reviewedAt = new Date();
    record.reviewedBy = req.user.id;
    await record.save();

    const populated = await DocVerification.findById(record._id)
      .populate("user", "name email phone specialty profileImage")
      .lean();
    const profile = await DocProfile.findOne({ user: populated.user?._id }).lean();

    res.status(200).json({
      success: true,
      message: `Doctor verification ${status.toLowerCase()} successfully`,
      verification: mapVerification({ ...populated, profile }),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getVerificationFile = async (req, res) => {
  try {
    streamStoredFile(req.params.fileId, res);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
