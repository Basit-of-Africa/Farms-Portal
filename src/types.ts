/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum UserRole {
  ADMIN = 'admin',
  FARM_MANAGER = 'farm_manager',
  INVESTOR = 'investor'
}

export enum PlotStatus {
  AVAILABLE = 'available',
  ACTIVE = 'active',
  HARVESTING = 'harvesting',
  DORMANT = 'dormant'
}

export enum UpdateType {
  GENERAL = 'general',
  PLANTING = 'planting',
  GROWTH = 'growth',
  HARVEST = 'harvest',
  MAINTENANCE = 'maintenance',
  WEATHER = 'weather',
  PEST = 'pest',
  MILESTONE = 'milestone'
}

export enum DocumentCategory {
  CONTRACT = 'contract',
  CERTIFICATE = 'certificate',
  REPORT = 'report',
  FINANCIAL = 'financial',
  LEGAL = 'legal',
  OTHER = 'other'
}

export enum DocumentVisibility {
  FARM = 'farm',
  PLOT = 'plot'
}

export enum FinancialStatus {
  PENDING = 'pending',
  PAID = 'paid',
  PARTIAL = 'partial',
  OVERDUE = 'overdue'
}

export interface User {
  id: string;
  username: string;
  role: UserRole;
  phone: string;
  profilePhoto?: string;
  email: string;
  name: string;
  /** scrypt hash on the server; never sent to the client */
  password?: string;
  isActive?: boolean;
  /** Set when the user signs in with a temporary password and must choose a new one */
  mustChangePassword?: boolean;
  /** Server-side session version; bumping it revokes all issued tokens */
  tokenVersion?: number;
  /** Privacy notice acknowledgement and consent records */
  privacy?: UserPrivacy;
}

export interface UserPrivacy {
  /** Version of the privacy notice the user last acknowledged */
  noticeVersion?: string;
  noticeAcknowledgedAt?: string;
  /** Opt-in consent to marketing / promotional messages (never pre-ticked) */
  marketingConsent?: boolean;
  marketingConsentAt?: string;
  /** Set when the account's personal data was erased (anonymised) */
  anonymisedAt?: string;
}

export interface Farm {
  id: string;
  name: string;
  location: string;
  state: string;
  totalPlots: number;
  totalHectares: number;
  description: string;
  coverImage?: string;
  dateEstablished: string;
  isActive: boolean;
  investorCount?: number;
  totalInvestmentReceived?: number;
  myPlotsCount?: number;
  myTotalInvested?: number;
  myPaidReturns?: number;
}

export interface FarmPlot {
  id: string;
  farmId: string;
  plotNumber: string;
  sizeHectares: number;
  sizeUnit?: string;
  cropType: string;
  status: PlotStatus;
}

export interface FarmMapNote {
  id: string;
  farmId: string;
  x: number; // percentage coordinate
  y: number; // percentage coordinate
  note: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  createdAt: string;
}

export interface InvestorPlot {
  id: string;
  investorId: string;
  plotId: string;
  investmentAmount: number;
  ownershipPercentage: number;
  startDate: string;
  contractRef: string;
  isActive: boolean;
}

export interface FarmManagerAssignment {
  id: string;
  managerId: string;
  farmId: string;
  assignedDate: string;
  isActive: boolean;
}

export interface UpdatePhoto {
  id: string;
  updateId: string;
  image: string; // Base64 or URL
  caption: string;
}

export interface FarmUpdateComment {
  id: string;
  updateId: string;
  parentId: string | null;
  userId: string;
  userName: string;
  userRole: string;
  content: string;
  createdAt: string;
}

export interface FarmUpdate {
  id: string;
  farmId: string;
  postedBy: string; // User ID
  postedByName: string; // User display name
  title: string;
  body: string;
  updateType: UpdateType;
  targetInvestorIds?: string[]; // 1 or more specific investors for personalized updates
  isPublished: boolean;
  createdAt: string;
  updatedAt?: string;
  photos: UpdatePhoto[];
  comments?: FarmUpdateComment[];
}

export interface Document {
  id: string;
  farmId: string;
  plotId?: string; // Null if visible to all farm investors
  uploadedBy: string; // User ID
  uploadedByName: string;
  title: string;
  fileUrl: string; // Can be Cloudinary URL or local data URL
  fileName: string;
  category: DocumentCategory;
  visibility: DocumentVisibility;
  description: string;
  uploadedAt: string;
  /** Private cloud storage reference (files are never exposed via a public URL) */
  storage?: { provider: 'cloudinary'; publicId: string; resourceType: string; format?: string; deliveryType: string };
}

export interface FinancialSummary {
  id: string;
  plotId: string; // plot FK
  uploadedBy: string; // Admin User ID
  period: string; // Q1, Q2, Q3, Q4, annual
  year: number;
  roiPercentage: number;
  payoutAmount: number;
  payoutDate: string;
  status: FinancialStatus;
  notes: string;
}

export interface SimulatedEmail {
  id: string;
  to: string;
  subject: string;
  body: string;
  htmlBody: string;
  sentAt: string;
  category: string;
  deliveryStatus?: 'simulated' | 'delivered' | 'failed';
  deliveryError?: string;
  senderId?: string;
  recipientId?: string;
  farmId?: string;
  relatedType?: 'update' | 'document' | 'financial' | 'welcome';
  relatedId?: string;
  isRead?: boolean;
  readAt?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: string;
  /** Message contained a credential; real deliveries store a redacted copy */
  containsCredentials?: boolean;
  /** Message-ID of the delivered email, used to match replies to it */
  providerMessageId?: string;
  /** Set when this email answers a reply that came in (InboundMessage id) */
  replyToInboundId?: string;
}

/** A reply from a farm owner, read from the replies mailbox (or sent in the portal). */
export interface InboundMessage {
  id: string;
  /** Portal account of the sender; null when only the original email matched */
  userId: string | null;
  fromEmail: string;
  fromName: string;
  subject: string;
  /** The new text of the reply, without the quoted original */
  text: string;
  /** Full text as received, including quoted parts */
  fullText: string;
  receivedAt: string;
  /** Message-ID header of the reply (used to skip duplicates and thread answers) */
  messageId: string;
  /** The portal email this answers (SimulatedEmail id), when known */
  inReplyToEmailId?: string;
  /** Conversation this belongs to: the first portal email, or the first message of a conversation the owner started */
  threadId?: string;
  /** How the reply was linked: email headers, sender + subject, or sender only */
  matchedBy: 'thread' | 'subject' | 'sender';
  /** Sent from an address other than the one on the account */
  fromDifferentAddress?: boolean;
  attachmentNames: string[];
  source: 'email' | 'portal';
  isRead: boolean;
  readAt?: string;
  answeredAt?: string;
  /** Deleted by an admin: content removed, kept only so it is not imported again */
  deletedAt?: string;
}

/** Mailbox the portal reads to bring farm owners' email replies in. */
export interface ReplySettings {
  enabled: boolean;
  imapHost: string;
  imapPort: number;
  imapUser: string;
  imapPass: string;
  /** Address replies go to (Reply-To). Empty: the From address. */
  replyTo: string;
  lastCheckedAt?: string;
  lastError?: string;
  lastImported?: number;
}

export interface SystemSettings {
  databaseMode: 'auto' | 'local_json' | 'postgres_forced';
  simulatedLatency: number;
  enableNotifications: boolean;
  enableEmailSimulation: boolean;
  minimumPayoutRoi: number;
  allowedCrops: string[];
  portalName: string;
  logoText: string;
  accentColor: string;
  announcementBanner: string;
  bannerType: 'info' | 'warning' | 'success' | 'none';
  emailServiceType?: 'simulation' | 'smtp' | 'brevo';
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  brevoApiKey?: string;
  brevoSenderEmail?: string;
  brevoSenderName?: string;
  privacy?: PrivacySettings;
  replies?: ReplySettings;
  // Branding (each company's own portal)
  /** The company's name, e.g. "Acme Farms" */
  companyName?: string;
  /** The company's main website, shown on the sign-in page */
  websiteUrl?: string;
  /** Brand colour as #rrggbb */
  brandColor?: string;
  /** Logo as a PNG, JPEG or WebP data URL */
  brandLogo?: string;
  /** Square app icons as PNG data URLs */
  brandIcon192?: string;
  brandIcon512?: string;
  /** False on a new install until the first-run setup is finished */
  setupCompleted?: boolean;
  /** When the daily retention purge last ran (ISO time) */
  retentionLastRunAt?: string;
}

/** Data-protection configuration (NDPA 2023 / GAID 2025, GDPR and similar laws). */
export interface PrivacySettings {
  controllerName: string;
  controllerAddress: string;
  controllerEmail: string;
  dpoName: string;
  dpoEmail: string;
  dpoPhone: string;
  /** Bump to require every user to re-acknowledge the notice */
  noticeVersion: string;
  noticeLastUpdated: string;
  /** Where data is hosted / transferred, shown in the notice */
  hostingDescription: string;
  /** Extra organisation-specific text appended to the notice */
  additionalNoticeText: string;
  /** Days to answer a data subject request */
  dsrResponseDays: number;
  /** Retention periods */
  retentionEmailLogDays: number;
  retentionAuditLogDays: number;
  retentionFinancialRecordsYears: number;
}

export interface AuditLogEntry {
  id: string;
  at: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  /** Non-identifying context only (ids, counts) - never names, emails or phone numbers */
  details?: string;
  ip?: string;
}

export type DataSubjectRequestType =
  | 'access'
  | 'rectification'
  | 'erasure'
  | 'restriction'
  | 'objection'
  | 'portability'
  | 'withdraw_consent'
  | 'other';

export interface DataSubjectRequest {
  id: string;
  userId: string;
  type: DataSubjectRequestType;
  details: string;
  status: 'open' | 'in_progress' | 'completed' | 'rejected';
  createdAt: string;
  dueAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNote?: string;
}

export interface BreachIncident {
  id: string;
  title: string;
  description: string;
  /** When the organisation became aware of the breach (starts the 72-hour clock) */
  detectedAt: string;
  reportedBy: string;
  dataCategories: string;
  estimatedAffected: number;
  likelyHighRisk: boolean;
  containmentActions: string;
  regulatorNotifiedAt?: string;
  subjectsNotifiedAt?: string;
  status: 'open' | 'contained' | 'closed';
  createdAt: string;
  updatedAt: string;
}
