"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { resolveChannelLogo } from "@/lib/logos/logoResolver";
import { initialsFromChannelName } from "@/lib/logos/normalizeLogoName";
import type { LogoSource, ResolvedChannelLogo } from "@/lib/logos/logoTypes";
import type { IPTVChannel } from "@/types/channel";

const failedUrls = new Set<string>();

interface ChannelLogoProps {
  channel?: IPTVChannel;
  size?: "normal" | "large";
  epgIcon?: string;
}

function fallbackClassBySource(source: LogoSource): string {
  if (source === "fallback") {
    return "from-slate-500/35 to-sky-500/30 light:from-sky-200/80 light:to-cyan-200/85";
  }
  return "from-sky-500/35 to-cyan-500/35 light:from-sky-300/80 light:to-cyan-200/85";
}

export function ChannelLogo({ channel, size = "normal", epgIcon }: ChannelLogoProps) {
  const dimensions = size === "large" ? "h-16 w-16 sm:h-20 sm:w-20" : "h-11 w-11";
  const fallbackText = useMemo(() => initialsFromChannelName(channel?.name ?? "TV"), [channel?.name]);
  const [resolved, setResolved] = useState<ResolvedChannelLogo | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (!channel) {
        setResolved(undefined);
        return;
      }

      const next = await resolveChannelLogo(channel, { epgIcon, onlySpainCatalog: true });
      if (!cancelled) {
        setResolved(next);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [channel, epgIcon]);

  const logoUrl = resolved?.url;
  const canShowImage = Boolean(logoUrl && !failedUrls.has(logoUrl));
  const title = process.env.NODE_ENV === "development" && resolved
    ? `logo:${resolved.source} conf:${resolved.confidence.toFixed(2)} normalized:${resolved.normalizedName}`
    : undefined;

  if (canShowImage && channel && logoUrl) {
    return (
      <div aria-label={`Logo de ${channel.name}`} className={`${dimensions} glass-card relative shrink-0 overflow-hidden rounded-2xl p-1.5`} role="img" title={title}>
        <Image
          alt={`Logo de ${channel.name}`}
          className="h-full w-full rounded-xl bg-white/10 object-contain"
          fill
          onError={() => {
            failedUrls.add(logoUrl);
            setResolved((current) => (current ? { ...current, url: undefined } : current));
          }}
          sizes={size === "large" ? "80px" : "44px"}
          src={logoUrl}
          unoptimized
        />
      </div>
    );
  }

  const source = resolved?.source ?? "fallback";
  const label = resolved?.fallbackText ?? fallbackText;

  return (
    <div
      aria-label={channel ? `Sin logo de ${channel.name}` : "Sin canal"}
      className={`${dimensions} grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${fallbackClassBySource(source)} text-[11px] font-semibold text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] light:text-slate-900`}
      role="img"
      title={title}
    >
      {label}
    </div>
  );
}
