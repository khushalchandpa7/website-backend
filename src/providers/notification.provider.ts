export type NotificationPurpose = 'signup' | 'login';

export interface NotificationProvider {
  /**
   * Sends an OTP notification to the recipient
   * @param to Destination email address (or phone number in SMS providers)
   * @param otp Plain text OTP
   * @param purpose Purpose of the OTP (signup or login)
   */
  send(to: string, otp: string, purpose: NotificationPurpose): Promise<void>;
}
