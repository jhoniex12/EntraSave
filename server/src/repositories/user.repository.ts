/** Users repository interface for authenticated profile settings. */
export interface UserProfileRecord {
  displayName: string | null;
  email: string;
  avatarUrl: string | null;
  passwordHash: string | null;
  googleId: string | null;
  facebookId: string | null;
  appleId: string | null;
}

export interface UserRepository {
  getProfile(userId: string): Promise<UserProfileRecord | null>;
  updateDisplayName(userId: string, displayName: string): Promise<number>;
  updateBaseCurrency(userId: string, currency: string): Promise<void>;
  /**
   * Permanently erase the user and everything they own, in one transaction.
   * Audit rows they authored keep their content but lose the link to the user.
   */
  deleteUser(userId: string): Promise<void>;
}
