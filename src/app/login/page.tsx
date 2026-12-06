import { LoginWorkspace } from "@/components/auth/login-workspace";
import { isSupabaseConfigured } from "@/lib/supabase";

export default function LoginPage() {
  return <LoginWorkspace supabaseConfigured={isSupabaseConfigured()} />;
}
