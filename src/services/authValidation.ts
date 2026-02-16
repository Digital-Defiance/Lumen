export interface RegistrationValidationResult {
  valid: boolean;
  errors: { field: string; message: string }[];
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegistration(
  username: string,
  email: string,
  password: string,
): RegistrationValidationResult {
  const errors: { field: string; message: string }[] = [];

  if (!username || username.trim() === '') {
    errors.push({ field: 'username', message: 'Username is required' });
  }

  if (!email || !EMAIL_PATTERN.test(email)) {
    errors.push({ field: 'email', message: 'A valid email is required' });
  }

  if (!password || password === '') {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  return { valid: errors.length === 0, errors };
}
