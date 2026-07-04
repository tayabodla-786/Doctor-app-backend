import express from "express";
import {
  sendMessage,
  markAsRead,
  sendAIMessage,
  sendVoiceMessage,
} from "../DoctorControllers/messageController.js";
import {
  getMessages,
  getAllMessages,
  getConversations,
  getContacts,
  createGroup,
  getGroupMessages,
  listGroups,
} from "../DoctorControllers/chatController.js";
import { protectDoctor, requireDoctorApproved } from "../middleware/authMiddleware.js";
import { upload } from "../utils/gridfs.js";

const router = express.Router();

router.post("/send", protectDoctor, requireDoctorApproved, sendMessage);
router.post("/ai", protectDoctor, requireDoctorApproved, sendAIMessage);
router.post("/voice", protectDoctor, requireDoctorApproved, upload.single("file"), sendVoiceMessage);

router.get("/conversations", protectDoctor, requireDoctorApproved, getConversations);
router.get("/contacts", protectDoctor, requireDoctorApproved, getContacts);
router.get("/chat/:otherUserId", protectDoctor, requireDoctorApproved, getMessages);
router.get("/all", protectDoctor, requireDoctorApproved, getAllMessages);

router.post("/group", protectDoctor, requireDoctorApproved, createGroup);
router.get("/group", protectDoctor, requireDoctorApproved, listGroups);
router.get("/group/:groupId", protectDoctor, requireDoctorApproved, getGroupMessages);

router.put("/read/:otherUserId", protectDoctor, requireDoctorApproved, markAsRead);

export default router;
