import { LandingStage } from "@/components/landing-stage";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export default function HomePage() {
  const supabaseReady = isSupabaseConfigured();

  return <LandingStage supabaseReady={supabaseReady} />;
}
