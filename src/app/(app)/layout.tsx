import { Sidebar, MobileNav } from "@/components/layout/Sidebar";
import { StoreHydrator } from "@/components/layout/StoreHydrator";
import { AvatarProvider } from "@/components/progress/AvatarProvider";
import { XPPopupLayer } from "@/components/progression/XPPopupLayer";
import { LevelUpModal } from "@/components/progression/LevelUpModal";
import { RankUpCeremony } from "@/components/progression/RankUpCeremony";
import { LadderPromotionToast } from "@/components/progression/LadderPromotionToast";
import { AchievementToast } from "@/components/progression/AchievementToast";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreHydrator>
      <AvatarProvider>
        <Sidebar />
        <MobileNav />
        <main className="min-h-screen pt-16 pb-28 md:pb-0">
          <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">{children}</div>
        </main>

        <XPPopupLayer />
        <LevelUpModal />
        <LadderPromotionToast />
        <AchievementToast />
        <RankUpCeremony />
      </AvatarProvider>
    </StoreHydrator>
  );
}
