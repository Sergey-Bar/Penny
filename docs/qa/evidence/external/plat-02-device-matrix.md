# PLAT-02 · Real-device matrix

**Owner:** Release owner · **Status:** open · **Closure:** One iPhone and one Android per release

## What this must prove

The release works on a real phone, not only in a desktop browser emulator: install, RTL Hebrew,
light/dark, the phone access path, offline and the app lock.

## Devices per release

- One iPhone on the current iOS, Safari, installed as a PWA.
- One Android on the current release, Chrome, installed as a PWA.
- At least one small screen (≤ 6.1") and one large screen.
- Hebrew and English; light and dark; the lock screen and one unlock.

## Checks

1. Install the PWA and open it from the home screen.
2. First sync or import, then read the month.
3. Set a budget and a goal with touch targets ≥ 44px.
4. Turn on the app lock, background the app, return and unlock.
5. Pull to refresh, lose the network, and confirm the stale/offline state is visible.
6. Privacy mode blurs numbers and screen readers still read them.
7. Upgrade to the next release without losing data.

## Artifacts in `artifacts/plat-02/`

- `devices.csv` — `device,os,browser,version,screen,locale,release`.
- `screenshots/` — light/dark and Hebrew/English for the changed surface.
- `results.md` — each check, pass/fail and the defect link.
- `defects.csv` — `id,severity,device,status,fix_release`.

## Exit checklist

- [ ] One iPhone and one Android per release.
- [ ] Every check recorded, no open P1.
- [ ] Defects fixed or accepted with an owner and expiry.
