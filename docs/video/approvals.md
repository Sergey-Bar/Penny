# Video approvals (G1–G4)

Every render in `docs/video/renders/` is `internal-draft-pending-approval`. A render is not public
until all four gates below are signed by a person and the evidence is linked here. Do not edit
`manifest.json` to mark a gate approved; record it here and keep the manifest as the draft record.

## Gates

- **G1 — script and storyboard:** script, storyboard and super list approved before capture.
- **G2 — claims and legal:** R2 sign-off against the production's claims card
  (`docs/video/claims-cards/`), which includes the never-use list, mandatory qualifiers, disclaimer,
  stable links and source dates. R2 is a person, not the renderer.
- **G3 — accessibility:** captions (burned-in + VTT/SRT) checked, contrast checked, 16:9 and 9:16 safe
  areas checked, captions legible on mobile.
- **G4 — final render pass:** voiceover and/or music mixed where the plan calls for it, caption sync
  checked, on-screen demo badge present on every product-UI scene, closing disclaimer present, stable
  links verified, filename matches the slate.

## P0 review table

Leave cells blank until signed. No approval has been recorded yet.

| ID | File stem | G1 | G2 | G3 | G4 | Reviewer | Date | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M01 | PEN-WEB-HERO-15 | pending | pending | pending | pending | | | |
| M02 | PEN-INTRO-90 | pending | pending | pending | pending | | | |
| M12 | PEN-INSTALL-75 | pending | pending | pending | pending | | | |
| M13 | PEN-CONNECT-90 | pending | pending | pending | pending | | | |
| M14 | PEN-FILE-75 | pending | pending | pending | pending | | | |
| M18 | PEN-TRUST-90 | pending | pending | pending | pending | | | |
| M20 | PEN-TRUST-NOT-60 | pending | pending | pending | pending | | | |

## Before a video is marked approved

1. Run `node scripts/video/check.mjs --renders`.
2. Read the claims card beside the draft; every factual statement and link must match it.
3. Confirm the draft carries the demo-data badge on every product-UI scene and the full closing
   disclaimer in the target locale.
4. Play the draft on desktop and mobile at 16:9 and 9:16; check captions and safe areas.
5. For M12/M13/M14/M18/M20, confirm the honest-limitations lines are still present (beta connections,
   preview before save, AI requires setup, unsigned installer, local storage boundary, usage heartbeat).
6. For any update to the website `tour-*.webm` files, wait for a reviewed replacement and keep the
   old file until then.
