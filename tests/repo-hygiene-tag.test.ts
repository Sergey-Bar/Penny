import { describe, expect, it } from "vitest";
import { isReleaseTag } from "../scripts/qa/lib/semver-tag.mjs";

describe("release tag hygiene", () => {
  it("accepts final and pre-release semver tags", () => {
    for (const tag of ["v1.0.0", "v4.0.0", "v4.0.0-rc.1", "v4.0.0-rc.2", "v4.0.0-beta.1+build.5"])
      expect(isReleaseTag(tag), tag).toBe(true);
  });

  it("rejects tags that are not v-prefixed semantic versions", () => {
    for (const tag of [
      "4.0.0",
      "v1.2",
      "v1.2.3.4",
      "v1.2.3-",
      "release-1",
      "v1.2.3_rc1",
      " v1.2.3",
    ])
      expect(isReleaseTag(tag), tag).toBe(false);
  });
});
