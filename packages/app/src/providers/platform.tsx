import type { Platform } from "@fm-notes/platform";
import { createContext, type ReactNode, useContext } from "react";

const PlatformCtx = createContext<Platform | null>(null);

export function PlatformProvider({
  platform,
  children,
}: {
  platform: Platform;
  children: ReactNode;
}) {
  return <PlatformCtx.Provider value={platform}>{children}</PlatformCtx.Provider>;
}

export function usePlatform(): Platform {
  const p = useContext(PlatformCtx);
  if (!p) throw new Error("PlatformProvider no está montado");
  return p;
}
