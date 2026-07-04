import express from "express";
import {
  initiateCall,
  updateCallStatus,
  getCall,
  getAgoraToken,
} from "../DoctorControllers/callController.js";
import { protectDoctor, requireDoctorApproved } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/initiate", protectDoctor, requireDoctorApproved, initiateCall);
router.get("/agora-token/:channelName", protectDoctor, requireDoctorApproved, getAgoraToken);
router.put("/:callId/status", protectDoctor, requireDoctorApproved, updateCallStatus);
router.get("/:callId", protectDoctor, requireDoctorApproved, getCall);

export default router;
