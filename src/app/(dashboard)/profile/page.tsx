import { CandidateProfileWorkspace } from "@/components/profile/candidate-profile-workspace";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function ProfilePage() {
  const supabaseConfigured = isSupabaseConfigured();

  return (
    <CandidateProfileWorkspace supabaseConfigured={supabaseConfigured} />
  );
}
