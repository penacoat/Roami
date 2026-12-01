import type { Report, ReportContentRequest, ReportContentResponse } from '@roami/shared';
import { ApiError } from '../api';
import { createReport } from '../repositories/ReportRepository';
import { requireUserId } from './TripService';

// Keep in step with validReport in firestore.rules.
export const MAX_REPORT_REASON_LENGTH = 500;
const MAX_CONTENT_ID_LENGTH = 200;
const CONTENT_TYPES: Report['contentType'][] = ['recommendation', 'comment', 'user'];

/**
 * Files a report for an administrator to review. Reporting doesn't hide
 * anything by itself, and the app can't read reports back.
 */
export async function reportContent(request: ReportContentRequest): Promise<ReportContentResponse> {
  const reporterId = requireUserId();
  if (!CONTENT_TYPES.includes(request.contentType)) {
    throw new ApiError('invalid-argument', 'You can report a recommendation, comment, or user.');
  }
  if (
    typeof request.contentId !== 'string' ||
    request.contentId.trim().length === 0 ||
    request.contentId.trim().length > MAX_CONTENT_ID_LENGTH
  ) {
    throw new ApiError('invalid-argument', 'Choose what to report.');
  }
  if (request.contentType === 'user' && request.contentId.trim() === reporterId) {
    throw new ApiError('invalid-argument', 'You cannot report yourself.');
  }
  const reason = typeof request.reason === 'string' ? request.reason.trim() : '';
  if (reason.length === 0) throw new ApiError('invalid-argument', 'Tell us what is wrong.');
  if (reason.length > MAX_REPORT_REASON_LENGTH) {
    throw new ApiError(
      'invalid-argument',
      `Keep the reason to ${MAX_REPORT_REASON_LENGTH} characters or fewer.`,
    );
  }
  await createReport({
    reporterId,
    contentType: request.contentType,
    contentId: request.contentId.trim(),
    reason,
    status: 'open',
    reviewedBy: null,
    createdAt: new Date().toISOString(),
  });
  return { reported: true };
}
