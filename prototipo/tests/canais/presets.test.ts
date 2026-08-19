import { describe, expect, it } from "vitest";
import { presetsPorPlataforma } from "@/lib/canais/presets";

describe("presetsPorPlataforma", () => {
  it("YouTube tem Vídeo longo e Shorts", () => {
    expect(presetsPorPlataforma("YouTube")).toEqual(["Vídeo longo", "Shorts"]);
  });

  it("Podcast tem Episódio", () => {
    expect(presetsPorPlataforma("Podcast")).toEqual(["Episódio"]);
  });

  it("Instagram tem Post e Reels", () => {
    expect(presetsPorPlataforma("Instagram")).toEqual(["Post", "Reels"]);
  });

  it("TikTok tem Corte e Original", () => {
    expect(presetsPorPlataforma("TikTok")).toEqual(["Corte", "Original"]);
  });

  it("Outro (ou qualquer plataforma livre) não tem preset", () => {
    expect(presetsPorPlataforma("Outro")).toEqual([]);
    expect(presetsPorPlataforma("Twitch")).toEqual([]);
  });
});
