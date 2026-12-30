/**
 * MDIP API client. Split by area; import from "@/lib/api" as before.
 */

export {
  SESSION_EXPIRED_EVENT,
  setOnPremisesMode,
  checkApiHealth,
  type AuthUser,
} from "./client";
export {
  loginUser,
  registerUser,
  loginWithGoogle,
  logoutUser,
  subscribeAuth,
} from "./auth";
export {
  ScheduleUploadError,
  inspectScheduleFile,
  uploadScheduleFile,
  fetchDelayRiskPrediction,
} from "./schedule";
export {
  fetchDecisionActions,
  flagDecisionAction,
  fetchAuditLog,
} from "./decisions";
export {
  downloadOperationalExport,
} from "./dashboard";
export {
  fetchCopilotStatus,
  askManufacturingCopilot,
  scoreSopDocument,
  fetchKnowledgeDocs,
  ingestKnowledgeDoc,
  extractSopFile,
  ingestSopClauses,
  loadSampleKnowledgeDocs,
  clearKnowledgeDocsApi,
  type SopDraft,
} from "./copilot";
export {
  fetchIRoomMaterials,
  fetchIRoomProjects,
  fetchIRoomDrawings,
  fetchIRoomQuotations,
  fetchIRoomOperations,
  ingestIRoomRecord,
  loadSampleIRoomApi,
  clearIRoomApi,
} from "./iroom";
export {
  type MlModelCard,
  type PredictionVersion,
  type PredictionVersionComparison,
  DEFAULT_MODEL_CARD,
  fetchMlModelCard,
  fetchPredictionHistory,
  fetchPredictionVersion,
} from "./model";
