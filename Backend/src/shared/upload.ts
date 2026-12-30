import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { v4 as uuidv4 } from "uuid";
import { AppError } from "./errors.js";

function ensureDir(dir: string): string {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

const recordingsDir = ensureDir(path.resolve(process.cwd(), "uploads", "recordings"));
const avatarsDir = ensureDir(path.resolve(process.cwd(), "uploads", "avatars"));
const presetsDir = ensureDir(path.resolve(process.cwd(), "uploads", "presets"));

const voiceStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, recordingsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || ".m4a";
    cb(null, `${Date.now()}-${uuidv4()}${ext}`);
  },
});

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, avatarsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || ".jpg";
    cb(null, `${Date.now()}-${uuidv4()}${ext}`);
  },
});

export const uploadVoice = multer({
  storage: voiceStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype.startsWith("audio/") ||
      file.mimetype === "application/octet-stream"
    ) {
      cb(null, true);
    } else {
      cb(new AppError(400, "INVALID_FILE_TYPE", "Only audio files are allowed."));
    }
  },
}).single("voice");

export const uploadAvatar = multer({
  storage: avatarStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new AppError(400, "INVALID_FILE_TYPE", "Only image files are allowed."));
    }
  },
}).single("avatar");

const presetAvatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, presetsDir),
  filename: (_req, file, cb) => {
    const ext = (path.extname(file.originalname) || ".png").toLowerCase();
    cb(null, `preset-${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
  },
});

export const uploadPresetAvatar = multer({
  storage: presetAvatarStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (
      ["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(
        file.mimetype.toLowerCase(),
      )
    ) {
      cb(null, true);
    } else {
      cb(
        new AppError(
          400,
          "INVALID_FILE_TYPE",
          "Only PNG, JPG, and WEBP images are allowed.",
        ),
      );
    }
  },
}).single("image");
