import { useEffect } from "react";

export type RoomThemeId = "warm" | "cool" | "dark";

export const ROOM_THEMES: Array<{
  id: RoomThemeId;
  name: string;
  subtitle: string;
  swatch: string;
  accent: string;
}> = [
  {
    id: "warm",
    name: "Hearth",
    subtitle: "Warm parchment and ember glow",
    swatch: "bg-[#fbf6ec]",
    accent: "bg-[#a83c10]",
  },
  {
    id: "cool",
    name: "Mist",
    subtitle: "Alpine stone and cedar sage",
    swatch: "bg-[#f1f5f3]",
    accent: "bg-[#265c50]",
  },
  {
    id: "dark",
    name: "Pine",
    subtitle: "Deep forest night and amber fire",
    swatch: "bg-[#131915]",
    accent: "bg-[#ee8243]",
  },
];

export function resolveRoomTheme(theme?: string): RoomThemeId {
  if (theme === "cool" || theme === "dark" || theme === "warm") {
    return theme;
  }
  return "warm";
}

export function useApplyTheme(theme: RoomThemeId) {
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    return () => {
      document.documentElement.setAttribute("data-theme", "warm");
    };
  }, [theme]);
}
