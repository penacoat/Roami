import type { Report } from '@roami/shared';
import { collection, doc, setDoc } from 'firebase/firestore';

import { db } from './firestore';

// Matches COLLECTIONS.reports in shared/src/models.ts.
const REPORTS = 'reports';

/** Files a report with a Firestore-generated ID. Reports can't be read back from the app. */
export async function createReport(report: Omit<Report, 'id'>): Promise<Report> {
  const ref = doc(collection(db, REPORTS));
  const saved: Report = { id: ref.id, ...report };
  await setDoc(ref, { ...saved });
  return saved;
}
