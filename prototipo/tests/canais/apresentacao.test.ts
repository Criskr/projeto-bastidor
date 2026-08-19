import { describe, expect, it } from "vitest";
import { corDoCanal, inicialDoCanal } from "@/lib/canais/apresentacao";

describe("corDoCanal", () => {
  it("é determinística para o mesmo id", () => {
    expect(corDoCanal("abc-123")).toBe(corDoCanal("abc-123"));
  });

  it("devolve uma cor em formato hexadecimal", () => {
    expect(corDoCanal("abc-123")).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("inicialDoCanal", () => {
  it("usa a primeira letra da primeira e da última palavra", () => {
    expect(inicialDoCanal("Cristofer Responde")).toBe("CR");
    expect(inicialDoCanal("Cortes do Cristofer")).toBe("CC");
  });

  it("usa as duas primeiras letras quando só há uma palavra", () => {
    expect(inicialDoCanal("Sinal")).toBe("SI");
  });
});
