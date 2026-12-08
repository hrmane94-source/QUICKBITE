import { studentSchema } from '@quickbite/shared';
import { z } from 'zod';

const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password cannot exceed 72 characters')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const loginFormSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email address is required')
    .email('Enter a valid email address'),
  password: z
    .string()
    .min(1, 'Password is required'),
});

export const registerFormSchema = z
  .object({
    fullName: z.string().trim().pipe(studentSchema.shape.displayName),
    email: z
      .string()
      .trim()
      .min(1, 'Email address is required')
      .email('Enter a valid email address'),
    password: passwordRule,
    confirmPassword: z
      .string()
      .min(1, 'Please confirm your password'),
    collegeId: studentSchema.shape.collegeId,
    acceptedTerms: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        message: 'Passwords do not match',
        path: ['confirmPassword'],
      });
    }
    if (!data.acceptedTerms) {
      ctx.addIssue({
        code: 'custom',
        message: 'You must accept the Terms and Privacy Policy to continue',
        path: ['acceptedTerms'],
      });
    }
  });

export const forgotPasswordFormSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email address is required')
    .email('Enter a valid email address'),
});

export const resetPasswordFormSchema = z
  .object({
    password: passwordRule,
    confirmPassword: z
      .string()
      .min(1, 'Please confirm your new password'),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        message: 'Passwords do not match',
        path: ['confirmPassword'],
      });
    }
  });

export type LoginFormInput = z.infer<typeof loginFormSchema>;
export type RegisterFormInput = z.infer<typeof registerFormSchema>;
export type ForgotPasswordFormInput = z.infer<typeof forgotPasswordFormSchema>;
export type ResetPasswordFormInput = z.infer<typeof resetPasswordFormSchema>;

export function validateWithSchema<T>(
  schema: z.ZodType<T>,
  values: unknown
): { ok: true; data: T } | { ok: false; fieldErrors: Record<string, string> } {
  const result = schema.safeParse(values);
  if (result.success) {
    return { ok: true, data: result.data };
  }

  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return { ok: false, fieldErrors };
}

export function getPasswordStrength(password: string): {
  label: 'Weak' | 'Fair' | 'Strong';
  score: 1 | 2 | 3;
} {
  if (!password || password.length < 8) {
    return { label: 'Weak', score: 1 };
  }
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialOrUpper = /[^A-Za-z0-9]/.test(password) || /[A-Z]/.test(password);
  if (hasLetter && hasNumber && hasSpecialOrUpper && password.length >= 10) {
    return { label: 'Strong', score: 3 };
  }
  if (hasLetter && hasNumber) {
    return { label: 'Fair', score: 2 };
  }
  return { label: 'Weak', score: 1 };
}
