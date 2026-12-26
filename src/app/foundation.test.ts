import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./foundation.css", import.meta.url), "utf8");

function luminance(hex: string) {
  const full = hex.length === 3 ? [...hex].map(digit => digit + digit).join("") : hex;
  const [red, green, blue] = [0, 2, 4].map(offset => {
    const value = parseInt(full.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

it.each(["light", "dark"])("keeps the %s semantic palette readable", theme => {
  const blocks = [...css.matchAll(/(?:^|\n)(:root|html\[data-theme=dark\]) \{([^}]+)\}/g)];
  const tokens = new Map<string, number>();
  for (const [, selector, body] of blocks) {
    if (selector !== ":root" && theme === "light") continue;
    for (const [, name, hex] of body.matchAll(/--([\w-]+):\s*#([\da-f]+);/gi)) {
      tokens.set(name, luminance(hex));
    }
  }
  function check(foreground: string, background: string, minimum: number) {
    const a = tokens.get(foreground)!;
    const b = tokens.get(background)!;
    const contrast = (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05);
    expect(contrast, foreground + " on " + background).toBeGreaterThanOrEqual(minimum);
  }
  for (const tone of ["success","warning","danger","info"]) check(tone, tone + "-bg", 4.5);
  check("id-ink","id-bg",4.5);
  check("on-primary","primary",4.5);
  check("on-primary","primary-hover",4.5);
  check("blue","soft",4.5);
  for (const surface of ["canvas","surface","surface-secondary"]) {
    for (const text of ["ink","muted"]) check(text,surface,4.5);
    for (const boundary of ["control-line","focus"]) check(boundary,surface,3);
  }
});

