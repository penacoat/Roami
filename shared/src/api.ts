import type {
  CommentId,
  KnownCost,
  PlaceId,
  PreparationTask,
  Ranking,
  RecommendationId,
  StartingPoint,
  TripId,
  TripStopId,
  Visit,
  WalkingLimit,
} from './models';
import type {
  CityLocation,
  CommentView,
  CityMatch,
  PlaceSummary,
  PublicUser,
  RecommendationView,
  SavedPlaceView,
  SearchResult,
  TripSummary,
  TripView,
} from './views';

/**
 * Error codes the app uses (they match Firebase error codes).
 * 'aborted' means the trip changed since you loaded it (stale revision).
 * Reload the trip and let the user retry. Nothing was saved.
 */
export type ApiErrorCode =
  | 'unauthenticated' // not signed in
  | 'permission-denied' // signed in but not allowed (e.g. not the trip owner)
  | 'invalid-argument' // the request failed validation
  | 'not-found'
  | 'already-exists' // e.g. the username is taken
  | 'aborted' // stale trip revision
  | 'unavailable' // an external service is down; show "unavailable", never zero
  | 'internal';

// ---------- Accounts and profiles ----------

/** Call after sign-up and sign-in. Creates the profile record if it doesn't exist yet. */
export interface EnsureProfileRequest {
  displayName?: string;
}
export interface EnsureProfileResponse {
  profile: PublicUser;
  created: boolean;
}

export interface GetProfileRequest {
  userId?: string; // omit for the signed-in user
}
export interface GetProfileResponse {
  profile: PublicUser;
}

export interface UpdateProfileRequest {
  name?: string;
  bio?: string;
  interests?: string[];
}
export interface UpdateProfileResponse {
  profile: PublicUser;
}

/**
 * Sets or changes the signed-in user's username. Input is trimmed, a leading
 * "@" is dropped, and it is lowercased; it must then be 3 to 20 of a-z, 0-9
 * and _. Fails with 'already-exists' if someone else has it. Changing frees
 * the old username for others.
 */
export interface SetUsernameRequest {
  username: string;
}
export interface SetUsernameResponse {
  profile: PublicUser;
}

/**
 * Finds users whose username starts with the query (case-insensitive, a
 * leading "@" is ignored), in alphabetical order. Leaves out the signed-in
 * user and users without a username. A query with characters a username
 * can't contain returns no users rather than an error.
 */
export interface SearchUsersRequest {
  query: string;
  limit?: number; // 1 to 20, default 20
}
export interface SearchUsersResponse {
  users: PublicUser[];
}

// ---------- Discovery and map ----------

export interface SearchCitiesRequest {
  query: string;
}
export interface SearchCitiesResponse {
  cities: CityLocation[];
}

/** Turns what the user typed into cities to choose from. Call once on submit, not per keystroke. */
export interface ResolveCityRequest {
  query: string;
}
export interface ResolveCityResponse {
  matches: CityMatch[]; // empty when nothing matched
}

/**
 * With cityId, a city opened for the first time is imported from OpenStreetMap
 * (this can take up to about 30 seconds), and a city imported more than 30 days
 * ago is refreshed in the background. Without cityId, only places already
 * stored under that city name are returned.
 */
export interface ListPlacesRequest {
  city: string;
  cityId?: string;
}
export interface ListPlacesResponse {
  places: PlaceSummary[];
}

/** For a map marker: the place and its recommendations. */
export interface GetPlaceRequest {
  placeId: PlaceId;
}
export interface GetPlaceResponse {
  place: PlaceSummary;
  recommendations: RecommendationView[];
}

export interface GetFeedRequest {
  city: string;
  cityId?: string;
  limit?: number;
  followingOnly?: boolean;
  /** The `nextCursor` from the previous page. Leave it out to get the newest. */
  cursor?: string;
}
export interface GetFeedResponse {
  items: RecommendationView[];
  /** Pass this as `cursor` to get the next page. Null or missing means there are no more. */
  nextCursor?: string | null;
}

export interface GetFollowingResponse {
  userId: string;
  userIds: string[];
}

export interface FollowUserRequest {
  userId: string;
}

export interface FollowUserResponse {
  followed: true;
}

export interface UnfollowUserRequest {
  userId: string;
}

export interface UnfollowUserResponse {
  unfollowed: true;
}

// Likes. Liking twice or unliking something you haven't liked is not an error.
export interface LikeRecommendationRequest {
  recommendationId: RecommendationId;
}
export interface LikeRecommendationResponse {
  liked: true;
}
export interface UnlikeRecommendationResponse {
  unliked: true;
}

/** Like counts for up to 50 recommendations, e.g. the cards on screen. */
export interface GetLikesRequest {
  recommendationIds: RecommendationId[];
}
export interface LikeSummary {
  count: number;
  likedByMe: boolean;
}
export interface GetLikesResponse {
  /** Keyed by recommendation ID. Every requested ID is present. */
  likes: Record<RecommendationId, LikeSummary>;
}

// Comments on a recommendation or a place. A reply sets parentCommentId to the
// comment it answers; isQuestion marks a question about a place.
export interface ListCommentsRequest {
  targetType: 'recommendation' | 'place';
  targetId: string;
}
export interface ListCommentsResponse {
  /** Active comments and replies, oldest first. */
  comments: CommentView[];
}

/**
 * Text is trimmed and must be 1 to 2000 characters. Fails with 'not-found' if
 * the recommendation, place, parent comment or reply place doesn't exist (or
 * was removed). A reply must be on the same recommendation or place as its parent.
 */
export interface AddCommentRequest {
  targetType: 'recommendation' | 'place';
  targetId: string;
  text: string;
  parentCommentId?: CommentId | null;
  isQuestion?: boolean;
  replyPlaceId?: PlaceId | null;
}
export interface AddCommentResponse {
  comment: CommentView;
}

/** Deletes one of your own comments. Replies to it stay. */
export interface DeleteCommentRequest {
  commentId: CommentId;
}
export interface DeleteCommentResponse {
  deleted: true;
}

/**
 * Reports a recommendation, comment or user for review. The reason is trimmed
 * and must be 1 to 500 characters. Reports can't be read back from the app.
 */
export interface ReportContentRequest {
  contentType: 'recommendation' | 'comment' | 'user';
  contentId: string;
  reason: string;
}
export interface ReportContentResponse {
  reported: true;
}

export interface SearchRecommendationsRequest {
  text: string;
  interests: string[];
  city: string;
  cityId?: string;
  limit?: number;
}
/** Exact matches come first, then broader matches. Each says why it matched. */
export interface SearchRecommendationsResponse {
  results: SearchResult[];
}

// ---------- Social recommendations ----------

export interface CreateRecommendationRequest {
  placeId: PlaceId;
  description: string; // must be nonempty
  tags: string[];
  visitDate?: string; // YYYY-MM-DD
  sourceLinks?: string[]; // external links only
}
export interface CreateRecommendationResponse {
  recommendation: RecommendationView;
}

export interface DeleteRecommendationRequest {
  recommendationId: RecommendationId;
}
export interface DeleteRecommendationResponse {
  deleted: true;
}

export interface ListMyRecommendationsRequest {}
export interface ListMyRecommendationsResponse {
  recommendations: RecommendationView[];
}

export interface ListRecommendationsByAuthorRequest {
  userId: string;
}
export interface ListRecommendationsByAuthorResponse {
  recommendations: RecommendationView[];
}

// ---------- Saved places ----------

/**
 * One saved entry per user and place. Saving another recommendation for a
 * place you already saved attaches it as a source and keeps your note.
 */
export interface SavePlaceRequest {
  placeId: PlaceId;
  recommendationId?: RecommendationId; // the recommendation that led to the save
}
export interface SavePlaceResponse {
  saved: SavedPlaceView;
}

export interface ListSavedPlacesRequest {
  // no fields
}
export interface ListSavedPlacesResponse {
  saved: SavedPlaceView[];
}

export interface UpdateSavedNoteRequest {
  placeId: PlaceId;
  personalNote: string;
}
export interface UpdateSavedNoteResponse {
  saved: SavedPlaceView;
}

export interface RemoveSavedRecommendationRequest {
  placeId: PlaceId;
  recommendationId: RecommendationId;
}

export interface RemoveSavedPlaceRequest {
  placeId: PlaceId;
}
export interface RemoveSavedPlaceResponse {
  removed: true;
}

/**
 * Puts back a place that was just removed (the Undo button), with its original
 * save date, note, and recommendation sources. Sources that are no longer
 * available are dropped. If the place was saved again in the meantime, the two
 * are merged and nothing already saved is overwritten.
 */
export interface RestoreSavedPlaceRequest {
  placeId: PlaceId;
  recommendationIds: RecommendationId[];
  personalNote: string;
  createdAt: string;
}
export interface RestoreSavedPlaceResponse {
  saved: SavedPlaceView;
}

// ---------- Trips ----------

export interface CreateTripRequest {
  city: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  dailyWindow: { start: string; end: string }; // "09:00" to "21:00"
  startingPoints?: StartingPoint[];
  walkingLimit?: WalkingLimit | null;
}
export interface CreateTripResponse {
  trip: TripView;
}

export interface ListTripsRequest {
  includeScheduledPlaces?: boolean;
}
export interface ListTripsResponse {
  trips: TripSummary[];
}

/**
 * Archives a finished trip (hides it from the main list) or brings it back.
 * Owner only. Does not need expectedRevision. Doing it twice is harmless.
 */
export interface SetTripArchivedRequest {
  tripId: TripId;
  archived: boolean;
}
export interface SetTripArchivedResponse {
  trip: TripView;
}

export interface GetTripRequest {
  tripId: TripId;
}
export interface GetTripResponse {
  trip: TripView;
}

export interface DeleteTripRequest {
  tripId: TripId;
  expectedRevision: number;
}

/** Adding a candidate does not schedule it. Does not need expectedRevision. */
export interface AddCandidateRequest {
  tripId: TripId;
  placeId: PlaceId;
  recommendationIds?: RecommendationId[];
}
export interface AddCandidateResponse {
  trip: TripView;
}

export interface RemoveCandidateRequest {
  tripId: TripId;
  placeId: PlaceId;
}
export interface RemoveCandidateResponse {
  trip: TripView;
}

// ---------- Scheduled stops (all need expectedRevision) ----------
// Send the revision you loaded. If the trip changed since then, the save is
// refused with 'aborted' and nothing changes. Success returns the trip with a new revision.

export interface AddStopRequest {
  tripId: TripId;
  expectedRevision: number;
  placeId: PlaceId;
  recommendationIds?: RecommendationId[];
  day: number; // 1-based
  order?: number; // 1 is first in the day; omit to append
  visitMinutes: number;
  startTime?: string | null; // "HH:mm" (24-hour); omit or null for an untimed stop
}
export interface AddStopResponse {
  trip: TripView;
}

export interface AddFixedActivityRequest {
  tripId: TripId;
  expectedRevision: number;
  day: number;
  title: string;
  startTime: string;
  visitMinutes: number;
}

export interface ApplyItineraryRequest {
  tripId: TripId;
  expectedRevision: number;
  placeIds: PlaceId[];
  strategy: 'earlier' | 'later';
}

export interface MoveStopRequest {
  tripId: TripId;
  expectedRevision: number;
  stopId: TripStopId;
  day: number;
  order: number;
}
export interface MoveStopResponse {
  trip: TripView;
}

export interface RemoveStopRequest {
  tripId: TripId;
  expectedRevision: number;
  stopId: TripStopId;
}
export interface RemoveStopResponse {
  trip: TripView;
}

// Sets when a stop starts and how long it lasts. startTime is "HH:mm" (24-hour),
// or null to leave the stop untimed. The stop must end by midnight.
export interface UpdateStopTimeRequest {
  tripId: TripId;
  expectedRevision: number;
  stopId: TripStopId;
  startTime: string | null;
  visitMinutes: number;
  // Calendar placement rejects overlaps with any timed activity.
  requireOpenSlot?: boolean;
}
export interface UpdateStopTimeResponse {
  trip: TripView;
}

export interface UpdateStopDetailsRequest {
  tripId: TripId;
  expectedRevision: number;
  stopId: TripStopId;
  isRequired?: boolean;
  cost?: KnownCost | null;
}

export interface StopPreparationRequest {
  tripId: TripId;
  stopId: TripStopId;
}

export interface SavePreparationRequest extends StopPreparationRequest {
  taskId?: string;
  title: string;
  bookingUrl: string | null;
  deadline: string | null;
  completed: boolean;
  reviewSchedule?: boolean;
}

export interface PlaceJournalResponse {
  visited: { place: PlaceSummary; visitDate: string }[];
  rankings: Ranking[];
}

// ---------- The contract ----------

/**
 * Maps each function name to its request and response. ApiClient uses
 * this so a call like callApi('savePlace', {...}) is type-checked end to end.
 */
export interface ApiContract {
  removeSavedRecommendation: {
    request: RemoveSavedRecommendationRequest;
    response: SavePlaceResponse;
  };
  searchCities: {
    request: SearchCitiesRequest;
    response: SearchCitiesResponse;
  };
  ensureProfile: {
    request: EnsureProfileRequest;
    response: EnsureProfileResponse;
  };
  getProfile: { request: GetProfileRequest; response: GetProfileResponse };
  updateProfile: {
    request: UpdateProfileRequest;
    response: UpdateProfileResponse;
  };
  setUsername: { request: SetUsernameRequest; response: SetUsernameResponse };
  searchUsers: { request: SearchUsersRequest; response: SearchUsersResponse };
  resolveCity: { request: ResolveCityRequest; response: ResolveCityResponse };
  listPlaces: { request: ListPlacesRequest; response: ListPlacesResponse };
  getPlace: { request: GetPlaceRequest; response: GetPlaceResponse };
  getFeed: { request: GetFeedRequest; response: GetFeedResponse };
  getFollowing: { request: Record<string, never>; response: GetFollowingResponse };
  followUser: { request: FollowUserRequest; response: FollowUserResponse };
  likeRecommendation: {
    request: LikeRecommendationRequest;
    response: LikeRecommendationResponse;
  };
  unlikeRecommendation: {
    request: LikeRecommendationRequest;
    response: UnlikeRecommendationResponse;
  };
  getLikes: { request: GetLikesRequest; response: GetLikesResponse };
  listComments: { request: ListCommentsRequest; response: ListCommentsResponse };
  addComment: { request: AddCommentRequest; response: AddCommentResponse };
  deleteComment: { request: DeleteCommentRequest; response: DeleteCommentResponse };
  reportContent: { request: ReportContentRequest; response: ReportContentResponse };
  unfollowUser: { request: UnfollowUserRequest; response: UnfollowUserResponse };
  searchRecommendations: {
    request: SearchRecommendationsRequest;
    response: SearchRecommendationsResponse;
  };
  createRecommendation: {
    request: CreateRecommendationRequest;
    response: CreateRecommendationResponse;
  };
  deleteRecommendation: {
    request: DeleteRecommendationRequest;
    response: DeleteRecommendationResponse;
  };
  listMyRecommendations: {
    request: ListMyRecommendationsRequest;
    response: ListMyRecommendationsResponse;
  };
  listRecommendationsByAuthor: {
    request: ListRecommendationsByAuthorRequest;
    response: ListRecommendationsByAuthorResponse;
  };
  savePlace: { request: SavePlaceRequest; response: SavePlaceResponse };
  listSavedPlaces: { request: ListSavedPlacesRequest; response: ListSavedPlacesResponse };
  updateSavedNote: { request: UpdateSavedNoteRequest; response: UpdateSavedNoteResponse };
  removeSavedPlace: { request: RemoveSavedPlaceRequest; response: RemoveSavedPlaceResponse };
  restoreSavedPlace: { request: RestoreSavedPlaceRequest; response: RestoreSavedPlaceResponse };
  createTrip: { request: CreateTripRequest; response: CreateTripResponse };
  listTrips: { request: ListTripsRequest; response: ListTripsResponse };
  setTripArchived: { request: SetTripArchivedRequest; response: SetTripArchivedResponse };
  getTrip: { request: GetTripRequest; response: GetTripResponse };
  deleteTrip: { request: DeleteTripRequest; response: { deleted: true } };
  addCandidate: {
    request: AddCandidateRequest;
    response: AddCandidateResponse;
  };
  removeCandidate: {
    request: RemoveCandidateRequest;
    response: RemoveCandidateResponse;
  };
  addStop: { request: AddStopRequest; response: AddStopResponse };
  addFixedActivity: {
    request: AddFixedActivityRequest;
    response: AddStopResponse;
  };
  applyItinerary: { request: ApplyItineraryRequest; response: AddStopResponse };
  moveStop: { request: MoveStopRequest; response: MoveStopResponse };
  removeStop: { request: RemoveStopRequest; response: RemoveStopResponse };
  updateStopTime: { request: UpdateStopTimeRequest; response: UpdateStopTimeResponse };
  updateStopDetails: { request: UpdateStopDetailsRequest; response: AddStopResponse };
  listPreparation: { request: StopPreparationRequest; response: { tasks: PreparationTask[] } };
  savePreparation: { request: SavePreparationRequest; response: { task: PreparationTask } };
  removePreparation: {
    request: StopPreparationRequest & { taskId: string };
    response: { deleted: true };
  };
  getPlaceJournal: { request: Record<string, never>; response: PlaceJournalResponse };
  markVisited: { request: { placeId: PlaceId; visitDate: string }; response: { visit: Visit } };
  saveRanking: {
    request: { category: string; placeIds: PlaceId[] };
    response: PlaceJournalResponse;
  };
}

export type ApiFunctionName = keyof ApiContract;
export type ApiRequest<K extends ApiFunctionName> = ApiContract[K]['request'];
export type ApiResponse<K extends ApiFunctionName> = ApiContract[K]['response'];
