import { setGlobalOptions } from 'firebase-functions/v2';

export const firebaseRegion = 'us-central1';

setGlobalOptions({
  concurrency: 40,
  maxInstances: 20,
  region: firebaseRegion,
  timeoutSeconds: 60,
});
