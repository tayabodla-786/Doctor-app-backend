import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import "dotenv/config";
import bcrypt from "bcrypt";
import { dbConnect } from "../config/dbConnection.js";
import User from "../models/User.js";
import { ROLES, getPermissionsForRole } from "../constants/roles.js";

const email = process.env.ADMIN_EMAIL || "admin@socialcure.com";
const password = process.env.ADMIN_PASSWORD || "Admin@123";
const name = process.env.ADMIN_NAME || "SocialCure Admin";

async function seedAdmin() {
  await dbConnect();

  const existing = await User.findOne({ email: email.toLowerCase(), role: ROLES.ADMIN });
  if (existing) {
    console.log(`Admin already exists: ${email}`);
    process.exit(0);
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  await User.create({
    name,
    email: email.toLowerCase(),
    password: hashedPassword,
    role: ROLES.ADMIN,
    permissions: getPermissionsForRole(ROLES.ADMIN),
    isVerified: true,
  });

  console.log("Admin user created successfully");
  console.log(`Email: ${email}`);
  console.log(`Password: ${password}`);
  process.exit(0);
}

seedAdmin().catch((error) => {
  console.error(error);
  process.exit(1);
});
