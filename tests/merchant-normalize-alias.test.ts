import { describe, expect, it } from "vitest";
import {
  normalizeMerchantV1,
  normalizeMerchantV2,
  normalizeMerchant,
} from "@/lib/merchant-normalize";

describe("merchant alias table", () => {
  it.each([
    ["AMZN Mktp US*4H7Y0", "amazon"],
    ["Amazon Marketplace 4421", "amazon"],
    ["amazon market", "amazon"],
    ["Apple.com/Bill", "apple"],
    ["Apple Bill", "apple"],
    ["Applecom Bill", "apple"],
    ["Apple com bill", "apple"],
    ["Applecom/bill", "apple"],
    ["Google Play", "google"],
    ["Google*Music", "google"],
    ["Googleplaystore", "google"],
    ["Netflix", "netflix"],
    ["Netflix.com", "netflix"],
    ["Netflixcom", "netflix"],
    ["Spotify AB", "spotify"],
    ["Spotify.com", "spotify"],
    ["Wolt.com", "wolt"],
  ])("resolves %s to %s", (value, expected) => {
    expect(normalizeMerchantV2(value)).toBe(expected);
  });

  it.each([
    ["Amazon Marketing", "amazon marketing"],
    ["Apple Pay Bill", "apple pay bill"],
    ["Apple Billboard", "apple billboard"],
    ["Apple/com/bill", "apple/com/bill"],
    ["Google Plex", "google plex"],
    ["Google", "google"],
    ["Netflix Comx", "netflix comx"],
    ["Netflix.ca", "netflix ca"],
    ["Spotify", "spotify"],
    ["Spotifyab", "spotifyab"],
    ["Spotify ABX", "spotify abx"],
    ["Wolt", "wolt"],
  ])("leaves %s alone as %s", (value, expected) => {
    expect(normalizeMerchantV2(value)).toBe(expected);
  });
});

describe("processor prefix boundaries", () => {
  it.each([
    ["Paypal", "paypal"],
    ["Paypalx *Coffee", "paypalx *coffee"],
    ["Google Music *Coffee", "google music *coffee"],
    ["Apple Payment *Coffee", "apple payment *coffee"],
    ["Square Coffee", "square coffee"],
    ["Paypal*", ""],
    ["Paypal Pay *Coffee", "paypal pay *coffee"],
  ])("keeps %s as %s", (value, expected) => {
    expect(normalizeMerchantV2(value)).toBe(expected);
  });

  it("keeps the read fallback when the processor prefix consumes everything", () => {
    expect(normalizeMerchant("PAYPAL *")).toBe("paypal");
  });
});

describe("trailing suffix branches", () => {
  it.each([
    ["2026-03-12", "2026-03-12"],
    ["20260312", ""],
    ["#12", ""],
    ["#", ""],
    ["Shop #12", "shop"],
    ["Branch #12", "branch"],
    ["Shop Branch #12", "shop"],
    ["Shop#12", ""],
    ["foo#12", "foo#12"],
    ["branch#12", ""],
    ["Shop Branch#12", "shop"],
    ["Shop Store 12", "shop"],
    ["Shop 12 34", "shop"],
    ["Shop - 12", "shop"],
    ["Shop -12", "shop -12"],
    ["Shop Inc. 12", "shop"],
    ["Shop 12/03", "shop"],
    ["Shop 12032026", "shop"],
  ])("normalizes %s to %s", (value, expected) => {
    expect(normalizeMerchantV2(value)).toBe(expected);
  });
});

describe("v1 frozen outputs", () => {
  it.each([
    ["Wolt***", "wolt"],
    ["Shop -", "shop"],
    ["Shop ---", "shop"],
    ["Shop - 12", "shop"],
    ["Shop 12", "shop"],
    ["Shop#12", "shop#12"],
    ["Shop #12", "shop"],
    ["Shop branch 12", "shop"],
    ["Shop branch", "shop"],
    ["Shopbranch", "shop"],
    ["mybranch", "my"],
    ["branch", ""],
    ["Shop סניף 123", "shop"],
    ["Shop סניף", "shop"],
    ["Shopסניף", "shop"],
    ["סניף", ""],
    ["Test branch 12 13", "test"],
    ["Shop 12 branch", "shop"],
    ["Shop 12.", "shop"],
    ["Shop # 12", "shop"],
    ["Shop _ 12", "shop"],
    ["Shop*12", "shop*12"],
    ["Shop 12.5.6", "shop 12.5.6"],
    ["12", "12"],
    ["7-11", "7-11"],
    ["AMZN Mktp - 4421", "amzn mktp"],
    ["Office 365", "office"],
    ["Coffee Ltd", "coffee ltd"],
    ["Coffee Ltd.", "coffee ltd"],
    ["Shop 1.5", "shop 1.5"],
    ["Shop 1.5.", "shop 1.5"],
    ["A1 23", "a1"],
    ["test@", "test@"],
  ])("normalizes %s to %s", (value, expected) => {
    expect(normalizeMerchantV1(value)).toBe(expected);
  });
});
