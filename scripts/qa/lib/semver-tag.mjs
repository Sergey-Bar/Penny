/**
 * Release tags are v-prefixed semantic versions. Pre-release tags such as `v4.0.0-rc.1` are valid
 * release candidates and must pass the tag hygiene check, alongside final `vX.Y.Z` tags.
 */
const RELEASE_TAG = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export function isReleaseTag(tag) {
  return RELEASE_TAG.test(tag);
}
