import { z } from 'zod';

/**
 * Shared Zod API & Domain Contracts for Project X.
 * Mirrors the Blueprint modular monolith boundaries:
 * identity, profiles, graph, content, media, feed, interactions,
 * notifications, safety, recommendations, compliance, analytics (Phase 5).
 */

export const SupportedLanguageSchema = z.enum(['en', 'hi', 'gu']);
export type SupportedLanguage = z.infer<typeof SupportedLanguageSchema>;

export const ThemePreferenceSchema = z.enum(['system', 'light', 'dark']);
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>;

export const AgeVerificationStatusSchema = z.enum([
  'unverified',
  'self_declared',
  'pending',
  'verified_18_plus',
  'rejected',
  'restricted',
  'expired',
]);
export type AgeVerificationStatus = z.infer<typeof AgeVerificationStatusSchema>;

export const AccountPrivacySchema = z.enum(['public', 'private']);
export type AccountPrivacy = z.infer<typeof AccountPrivacySchema>;

export const InterestCategorySchema = z.enum([
  'everyday-life',
  'places-travel',
  'photography',
  'fashion-style',
  'grooming-care',
  'grwm',
  'food-culture',
  'creative-arts',
]);
export type InterestCategory = z.infer<typeof InterestCategorySchema>;

export const UserProfileSchema = z.object({
  id: z.string(),
  username: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[a-z0-9_]+$/),
  displayName: z.string().min(1).max(50),
  bio: z.string().max(220).default(''),
  avatarUrl: z.string().nullable(),
  city: z.string().max(60).optional(),
  privacy: AccountPrivacySchema,
  ageVerificationStatus: AgeVerificationStatusSchema,
  interests: z.array(InterestCategorySchema).default([]),
  followersCount: z.number().int().nonnegative(),
  followingCount: z.number().int().nonnegative(),
  postsCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  isVerifiedCreator: z.boolean().default(false),
  dpdpConsentAcceptedAt: z.string().nullable().default(null),
  onboardingCompleted: z.boolean().default(false),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const RelationshipStateSchema = z.object({
  isFollowing: z.boolean(),
  hasPendingFollowRequest: z.boolean(),
  isFollowedBy: z.boolean(),
  isBlocked: z.boolean(),
  isMuted: z.boolean(),
});
export type RelationshipState = z.infer<typeof RelationshipStateSchema>;

export const MediaVariantSchema = z.object({
  url: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  quality: z.enum(['low', 'standard', 'high']),
});

export const MediaAssetSchema = z.object({
  id: z.string(),
  kind: z.enum(['image', 'video']),
  aspectRatio: z.number().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  altText: z.string().max(300).default(''),
  previewUrl: z.string(),
  variants: z.array(MediaVariantSchema).default([]),
  hlsUrl: z.string().optional(),
  posterUrl: z.string().optional(),
  durationSec: z.number().positive().optional(),
  captionsText: z.string().optional(),
  exifStripped: z.boolean().default(true),
  signedExpiresAt: z.string().nullable().default(null),
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

export const PostVisibilitySchema = z.enum(['public', 'followers', 'private']);
export type PostVisibility = z.infer<typeof PostVisibilitySchema>;

export const RecommendationReasonSchema = z.object({
  code: z.enum([
    'following',
    'interest_match',
    'fresh_original',
    'local_place',
    'diverse_creator',
  ]),
  label: z.string(),
});
export type RecommendationReason = z.infer<typeof RecommendationReasonSchema>;

export const PostItemSchema = z.object({
  id: z.string(),
  author: UserProfileSchema.pick({
    id: true,
    username: true,
    displayName: true,
    avatarUrl: true,
    privacy: true,
    city: true,
    isVerifiedCreator: true,
  }),
  kind: z.enum(['photo', 'carousel', 'motion']),
  caption: z.string().max(1200),
  locationLabel: z.string().max(80).optional(),
  hashtags: z.array(z.string()).default([]),
  category: InterestCategorySchema,
  media: z.array(MediaAssetSchema).min(1),
  visibility: PostVisibilitySchema,
  contentWarning: z.string().max(120).nullable().default(null),
  createdAt: z.string(),
  /** Server-authoritative counters */
  counters: z.object({
    likes: z.number().int().nonnegative(),
    comments: z.number().int().nonnegative(),
    saves: z.number().int().nonnegative(),
    shares: z.number().int().nonnegative(),
    views: z.number().int().nonnegative().optional(),
  }),
  viewerState: z.object({
    liked: z.boolean(),
    saved: z.boolean(),
    hidden: z.boolean(),
    canView: z.boolean(),
    unavailableReason: z
      .enum(['deleted', 'private_account', 'blocked', 'restricted'])
      .nullable()
      .default(null),
  }),
  recommendationReason: RecommendationReasonSchema.nullable().default(null),
});
export type PostItem = z.infer<typeof PostItemSchema>;

export const CommentItemSchema = z.object({
  id: z.string(),
  postId: z.string(),
  author: UserProfileSchema.pick({
    id: true,
    username: true,
    displayName: true,
    avatarUrl: true,
  }),
  body: z.string().min(1).max(500),
  createdAt: z.string(),
});
export type CommentItem = z.infer<typeof CommentItemSchema>;

export const CursorPageSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    items: z.array(itemSchema),
    nextCursor: z.string().nullable(),
    hasMore: z.boolean(),
    serverTimestamp: z.string(),
  });

export const NotificationTypeSchema = z.enum([
  'like',
  'comment',
  'new_follower',
  'follow_request',
  'follow_accepted',
  'safety_update',
]);

export const NotificationItemSchema = z.object({
  id: z.string(),
  type: NotificationTypeSchema,
  actor: UserProfileSchema.pick({
    id: true,
    username: true,
    displayName: true,
    avatarUrl: true,
  }).nullable(),
  postId: z.string().nullable(),
  summary: z.string(),
  read: z.boolean(),
  createdAt: z.string(),
  actionableFollowRequestId: z.string().nullable().default(null),
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export const ReportReasonSchema = z.enum([
  'harassment_or_hate',
  'non_consensual_or_privacy',
  'underage_or_child_safety',
  'spam_or_manipulation',
  'copyright_infringement',
  'misleading_or_harmful',
]);
export type ReportReason = z.infer<typeof ReportReasonSchema>;

export const ModerationAppealSchema = z.object({
  id: z.string(),
  targetType: z.enum(['post', 'account']),
  targetId: z.string(),
  status: z.enum(['submitted', 'under_review', 'resolved']),
  reason: z.string().min(10).max(600),
  createdAt: z.string(),
});
export type ModerationAppeal = z.infer<typeof ModerationAppealSchema>;

export const UserSettingsSchema = z.object({
  theme: ThemePreferenceSchema,
  language: SupportedLanguageSchema,
  dataSaver: z.boolean(),
  reduceMotionOverride: z.boolean(),
  privacy: AccountPrivacySchema,
  notifications: z.object({
    likes: z.boolean(),
    comments: z.boolean(),
    follows: z.boolean(),
    safety: z.boolean(),
  }),
  recommendations: z.object({
    allowInterestSignals: z.boolean(),
    defaultFeedMode: z.enum(['for-you', 'following']),
    lastResetAt: z.string().nullable(),
  }),
});
export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const SignedUploadSessionSchema = z.object({
  uploadId: z.string(),
  signedUrl: z.string(),
  storageKey: z.string(),
  expiresAt: z.string(),
  maxBytes: z.number().int().positive(),
  chunkSizeBytes: z.number().int().positive(),
});
export type SignedUploadSession = z.infer<typeof SignedUploadSessionSchema>;

export const ProcessingStatusSchema = z.enum([
  'queued',
  'scanning_malware',
  'stripping_exif',
  'transcoding',
  'published',
  'failed',
]);
export type ProcessingStatus = z.infer<typeof ProcessingStatusSchema>;

export const CreatorInsightsSchema = z.object({
  periodLabel: z.string(),
  qualifiedViews: z.number().int().nonnegative(),
  genuineInteractions: z.number().int().nonnegative(),
  savesCount: z.number().int().nonnegative(),
  avgWatchCompletionPct: z.number().min(0).max(100).nullable(),
  followerGrowthNet: z.number().int().nullable(),
  dataStatus: z.enum(['available', 'insufficient_data']).default('insufficient_data'),
  monetizationStatus: z.literal('phase_6_locked'),
  monetizationNotice: z.string(),
});
export type CreatorInsights = z.infer<typeof CreatorInsightsSchema>;

/** Auth / Onboarding Form Validation Schemas */
export const SignInSchema = z.object({
  identifier: z.string().min(3, 'Enter your email, phone, or username'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
export type SignInInput = z.infer<typeof SignInSchema>;

export const SignUpSchema = z.object({
  contact: z
    .string()
    .min(5, 'Enter a valid email address or Indian mobile number'),
  password: z
    .string()
    .min(8, 'Use at least 8 characters')
    .max(128, 'Password is too long'),
  dateOfBirth: z.string().min(1, 'Date of birth is required for 18+ assurance'),
  ageAssuranceMethod: z.enum(['digilocker_token', 'document_check', 'verified_id_partner']),
  dpdpConsent: z.literal(true, {
    errorMap: () => ({ message: 'DPDP privacy & 18+ terms acknowledgement is required' }),
  }),
});
export type SignUpInput = z.infer<typeof SignUpSchema>;

export const OnboardingProfileSchema = z.object({
  username: z
    .string()
    .min(3, 'Minimum 3 characters')
    .max(24, 'Maximum 24 characters')
    .regex(/^[a-z0-9_]+$/, 'Use lowercase letters, numbers, and underscores only'),
  displayName: z.string().min(2, 'Display name is required').max(50),
  bio: z.string().max(220).optional().default(''),
  city: z.string().max(60).optional().default(''),
  privacy: AccountPrivacySchema,
  interests: z.array(InterestCategorySchema).min(2, 'Choose at least 2 interests'),
});
export type OnboardingProfileInput = z.infer<typeof OnboardingProfileSchema>;
