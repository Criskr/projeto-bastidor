export const PLATAFORMAS = ["YouTube", "TikTok", "Instagram", "Podcast", "Outro"] as const;

const PRESETS: Record<string, string[]> = {
  YouTube: ["Vídeo longo", "Shorts"],
  TikTok: ["Corte", "Original"],
  Instagram: ["Post", "Reels"],
  Podcast: ["Episódio"],
};

export function presetsPorPlataforma(plataforma: string): string[] {
  return PRESETS[plataforma] ?? [];
}
