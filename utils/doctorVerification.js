import DocVerification from "../models/DocVerification.js";

export const getDoctorVerificationStatus = async (userId) => {
  const record = await DocVerification.findOne({ user: userId }).lean();
  return record?.status || null;
};

export const isDoctorAdminApproved = async (userId) => {
  const status = await getDoctorVerificationStatus(userId);
  return status === "Approved";
};
