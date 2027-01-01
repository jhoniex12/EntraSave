import Constants from 'expo-constants';

/** The app talks only to the production API. */
export const API_BASE = 'https://entrasave.com/api';
export const WEBSITE = 'https://entrasave.com';
export const PRIVACY_URL = `${WEBSITE}/privacy`;
export const TERMS_URL = `${WEBSITE}/terms`;
export const MANAGE_ACCOUNT_URL = `${WEBSITE}/manage-account`;

/** App-started Google/Facebook/Apple flows return here (see server MOBILE_RETURN_URL). */
export const OAUTH_RETURN_URL = 'entrasave://oauth';

/**
 * Development builds started with EXPO_PUBLIC_DEMO=1 run on built-in sample data
 * instead of the network (simulator/web screenshots). Never in release builds.
 */
export const IS_DEMO = __DEV__ && process.env.EXPO_PUBLIC_DEMO === '1';

export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
