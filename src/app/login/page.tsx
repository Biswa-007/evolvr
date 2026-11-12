import { LoginForm } from "./LoginForm";

interface LoginPageProps {
  searchParams: Promise<{
    error?: string;
    error_description?: string;
  }>;
}

function resolveInitialError(error?: string, errorDescription?: string): string | null {
  const description = errorDescription?.trim();
  if (description && description !== "{}") {
    return description;
  }
  if (error === "recovery_failed") {
    return "Your password reset link is invalid or has expired. Use Forgot password? below to request a new one.";
  }
  if (error === "auth_failed") {
    return "Your sign-in link is invalid or has expired. Please request a new one.";
  }
  if (error?.trim()) {
    return "Sign-in could not be completed. Please try again.";
  }
  return null;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const initialError = resolveInitialError(params.error, params.error_description);

  return <LoginForm initialError={initialError} />;
}
