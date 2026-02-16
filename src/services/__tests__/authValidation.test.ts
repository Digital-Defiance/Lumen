import { describe, it, expect } from 'vitest';
import { validateRegistration } from '../authValidation';

describe('validateRegistration', () => {
  it('returns valid for correct inputs', () => {
    const result = validateRegistration('alice', 'alice@example.com', 'secret');
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('returns invalid when username is empty', () => {
    const result = validateRegistration('', 'a@b.com', 'pass');
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual({ field: 'username', message: 'Username is required' });
  });

  it('returns invalid when username is only whitespace', () => {
    const result = validateRegistration('   ', 'a@b.com', 'pass');
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual({ field: 'username', message: 'Username is required' });
  });

  it('returns invalid when email has no @', () => {
    const result = validateRegistration('bob', 'notanemail', 'pass');
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual({ field: 'email', message: 'A valid email is required' });
  });

  it('returns invalid when email is empty', () => {
    const result = validateRegistration('bob', '', 'pass');
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual({ field: 'email', message: 'A valid email is required' });
  });

  it('returns invalid when password is empty', () => {
    const result = validateRegistration('bob', 'b@c.com', '');
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual({ field: 'password', message: 'Password is required' });
  });

  it('collects multiple errors at once', () => {
    const result = validateRegistration('', '', '');
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(3);
  });

  it('accepts username with leading/trailing spaces if non-empty after trim', () => {
    const result = validateRegistration(' alice ', 'a@b.com', 'pass');
    expect(result.valid).toBe(true);
  });
});
