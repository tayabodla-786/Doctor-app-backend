import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import "dotenv/config";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { GridFSBucket } from "mongodb";
import { Readable } from "stream";
import { dbConnect } from "../config/dbConnection.js";
import User from "../models/User.js";
import DocProfile from "../models/DocProfile.js";
import DocVerification from "../models/DocVerification.js";
import { ROLES } from "../constants/roles.js";

const DOCTOR_EMAIL = process.env.TEST_DOCTOR_EMAIL || "doctor.test@socialcure.com";
const DOCTOR_PASSWORD = process.env.TEST_DOCTOR_PASSWORD || "Doctor@123";
const DOCTOR_NAME = process.env.TEST_DOCTOR_NAME || "Dr. Test Ahmed";

const SAMPLE_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF"
);

function uploadSampleFile(bucket, originalName, content, contentType) {
  return new Promise((resolve, reject) => {
    const filename = `seed_${Date.now()}_${originalName}`;
    const uploadStream = bucket.openUploadStream(filename, {
      contentType,
      metadata: { originalName },
    });

    Readable.from(content).pipe(uploadStream);
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => {
      resolve({
        gridId: uploadStream.id,
        filename: uploadStream.filename,
        originalName,
        contentType,
      });
    });
  });
}

async function seedTestDoctor() {
  await dbConnect();

  const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: "uploads" });

  let user = await User.findOne({ email: DOCTOR_EMAIL.toLowerCase(), role: ROLES.DOCTOR });

  if (!user) {
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(DOCTOR_PASSWORD, salt);

    user = await User.create({
      name: DOCTOR_NAME,
      email: DOCTOR_EMAIL.toLowerCase(),
      password: hashedPassword,
      role: ROLES.DOCTOR,
      specialty: "Cardiology",
      isVerified: true,
    });
    console.log("Created test doctor account");
  } else {
    console.log("Test doctor account already exists — updating profile & documents");
  }

  let profile = await DocProfile.findOne({ user: user._id });
  const licenseId = profile?.licenseId || `LIC-TEST-${String(user._id).slice(-6)}`;

  if (!profile) {
    profile = await DocProfile.create({
      user: user._id,
      degree: "MBBS",
      specialty: "Cardiology",
      experience: "5",
      hospitalName: "City Medical Center",
      address: "123 Health Street, Karachi",
      licenseId,
    });
    console.log("Created doctor professional profile");
  }

  const [degreeCertificate, medicalLicense, cnicProof] = await Promise.all([
    uploadSampleFile(bucket, "degree_certificate.pdf", SAMPLE_PDF, "application/pdf"),
    uploadSampleFile(bucket, "medical_license.pdf", SAMPLE_PDF, "application/pdf"),
    uploadSampleFile(bucket, "cnic_proof.pdf", SAMPLE_PDF, "application/pdf"),
  ]);

  await DocVerification.findOneAndUpdate(
    { user: user._id },
    {
      user: user._id,
      degreeCertificate,
      medicalLicense,
      cnicProof,
      status: "Pending",
      submittedAt: new Date(),
      reviewedAt: null,
      reviewedBy: null,
      remarks: "",
    },
    { upsert: true, new: true }
  );

  console.log("");
  console.log("Test doctor ready with uploaded documents (Pending verification)");
  console.log("------------------------------------------------");
  console.log(`Doctor Email   : ${DOCTOR_EMAIL}`);
  console.log(`Doctor Password: ${DOCTOR_PASSWORD}`);
  console.log("");
  console.log("Admin verify steps:");
  console.log("1. Login at http://localhost:3000/login");
  console.log("2. Go to Doctors or Verification page");
  console.log("3. Click View on Dr. Test Ahmed");
  console.log("4. Review documents and click Approve Doctor");
  console.log("");
  console.log("Doctor app steps:");
  console.log("1. Login with the doctor credentials above");
  console.log("2. You will see 'Application Under Review'");
  console.log("3. After admin approves, tap Refresh Status");
  console.log("4. You will see 'You are verified' and full account access");
  console.log("");

  process.exit(0);
}

seedTestDoctor().catch((error) => {
  console.error(error);
  process.exit(1);
});
