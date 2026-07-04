import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import { GridFsStorage } from "multer-gridfs-storage";
import { ObjectId, GridFSBucket } from "mongodb";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const uploadsDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log("Created uploads directory:", uploadsDir);
}

const IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".heic",
  ".heif",
  ".bmp",
]);

export const isProfileImageFile = (file) => {
  if (!file) return false;

  const mime = (file.mimetype || "").toLowerCase();
  if (mime.startsWith("image/")) return true;

  const ext = path.extname(file.originalname || "").toLowerCase();
  if (IMAGE_EXTENSIONS.has(ext)) return true;

  if (mime === "application/octet-stream" && ext) {
    return IMAGE_EXTENSIONS.has(ext);
  }

  return false;
};

const gridFsStorage = new GridFsStorage({
  db: () => mongoose.connection.db,
  file: (_req, file) => ({
    bucketName: "uploads",
    filename: `doc_${Date.now()}_${file.originalname}`,
    metadata: {
      originalName: file.originalname,
      contentType: file.mimetype,
    },
  }),
});

export const upload = multer({
  storage: gridFsStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
});

export const profileImageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadsDir);
    },
    filename: (_req, file, cb) => {
      let ext = path.extname(file.originalname || "").toLowerCase();
      if (!ext || !IMAGE_EXTENSIONS.has(ext)) {
        ext = ".jpg";
      }
      cb(null, `profile_${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (isProfileImageFile(file)) {
      cb(null, true);
      return;
    }
    cb(new Error("Only image files are allowed"));
  },
});

export const handleMulterError = (err, req, res, next) => {
  if (!err) return next();

  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({
      success: false,
      message: "Image must be 5MB or smaller",
    });
  }

  if (err.message?.includes("Only image files are allowed")) {
    return res.status(400).json({
      success: false,
      message: "Only image files are allowed",
    });
  }

  return next(err);
};

export function streamStoredFile(fileId, res) {
  if (!fileId) {
    res.status(404).json({ success: false, message: "File not found" });
    return;
  }

  const idString = String(fileId);

  if (ObjectId.isValid(idString)) {
    const bucket = new GridFSBucket(mongoose.connection.db, { bucketName: "uploads" });
    const downloadStream = bucket.openDownloadStream(new ObjectId(idString));

    downloadStream.on("error", () => {
      const diskPath = path.join(uploadsDir, idString);
      if (fs.existsSync(diskPath)) {
        res.sendFile(diskPath);
        return;
      }
      res.status(404).json({ success: false, message: "File not found" });
    });

    downloadStream.pipe(res);
    return;
  }

  const diskPath = path.join(uploadsDir, idString);
  if (fs.existsSync(diskPath)) {
    res.sendFile(diskPath);
    return;
  }

  res.status(404).json({ success: false, message: "File not found" });
}
