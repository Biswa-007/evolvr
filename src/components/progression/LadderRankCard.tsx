"use client";

import { LadderTier } from "@/lib/types";
import { ladderTierColor, divisionLabel } from "@/lib/xp-engine";
import { RankBadge } from "@/components/progression/RankBadge";

export function LadderRankCard({
  name,
  tier,
  division,
  lp,
  subtitle,
  icon,
}: {
  name: string;
  tier: LadderTier;
  division: number | null;
  lp: number;
  subtitle?: string;
  icon: React.ReactNode;
}) {
  const color = ladderTierColor(tier);

  return (
    <div className="rpg-panel flex flex-col items-center gap-3 px-4 py-5 min-w-[150px]">
      <RankBadge color={color} size={64}>
        {icon}
      </RankBadge>
      <div className="text-center">
        <p className="rpg-title font-bold text-sm" style={{ color }}>
          {tier} {divisionLabel(division)}
        </p>
        <p className="text-xs font-medium text-rpg-text mt-0.5">{name}</p>
        {subtitle && <p className="text-[11px] text-rpg-dim mt-0.5">{subtitle}</p>}
      </div>
      <div className="w-full">
        <div className="h-1.5 rounded-sm bg-[var(--rpg-inset)] border border-[var(--rpg-border-muted)] overflow-hidden">
          <div className="h-full transition-all" style={{ width: `${lp}%`, background: color }} />
        </div>
        <p className="font-mono-tabular text-[11px] text-rpg-muted mt-1 text-center">{lp} LP</p>
      </div>
    </div>
  );
}
