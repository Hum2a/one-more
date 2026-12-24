export {
  CLOSE_CODE_VERSION_MISMATCH,
  MAX_MESSAGE_BYTES,
  PROTOCOL_VERSION,
  checkCompatibility,
  createCheckpointFrame,
  parseClientMessage,
  parseServerMessage,
  utf8ByteLength,
  validateAction,
  validateClientMessage,
  validateServerMessage,
} from './messages'

export type {
  ClientMessage,
  CompatibilityResult,
  ErrorCode,
  HandshakeInfo,
  RedactedSnapshot,
  RejectCode,
  ServerMessage,
  ValidationResult,
} from './messages'
