# Israeli financial glossary

Fixed wording for Penny's Hebrew UI. Use the Hebrew column exactly; do not translate these terms
word-for-word from English. The Russian column is for the trust and legal pages: keep the official
Hebrew financial term in parentheses on first use, because Israeli documents use it.

| English | Hebrew | Russian | Notes |
| --- | --- | --- | --- |
| Pension | פנסיה | пенсия (פנסיה) | One yod. Not פנסייה. |
| Provident fund | קופת גמל | сберегательный фонд (קופת גמל) | The savings fund; not a pension. |
| Study fund | קרן השתלמות | фонд повышения квалификации (קרן השתלמות) | Not קרן לימודים. |
| Credit point | נקודת זיכוי | налоговый балл (נקודת זיכוי) | Plural: נקודות זיכוי. |
| VAT | מע״מ | НДС (מע״מ) | Gershayim (״), not a straight quote. |
| Income tax | מס הכנסה | подоходный налог (מס הכנסה) | |
| National Insurance | ביטוח לאומי | национальное страхование (ביטוח לאומי) | |
| Severance pay | פיצויי פיטורים | выходное пособие (פיצויי פיטורים) | |
| Mortgage | משכנתה | ипотека (משכנתה) | The standard spelling in this app. |

When a new key names one of these products, reuse the existing key instead of adding a synonym.
The guard in `tests/i18n-glossary.test.ts` pins the main product strings.

## French style guide

French (`fr`) is a first-class locale at parity with Hebrew and English. No French page or string
may fall back to English, Hebrew or Russian. Machine translation is a draft only until a native
French speaker with Israeli financial/legal knowledge reviews it.

- Address the reader as `vous` (never `tu`). Keep imperative labels consistent (`Choisir`,
  `Enregistrer`, `Continuer`).
- Keep product and platform names as written: Penny, Pip, Tailscale, iOS, Android, Google Play,
  App Store, PostgreSQL, GitHub.
- Israeli instruments use the standard French term with the Hebrew term in parentheses on first use
  in a page, for example `pension (פנסיה)`, `kupat gemel (קופת גמל)`,
  `keren hishtalmut (קרן השתלמות)`.
- Typography: typographic apostrophe (`’`), French quotation marks `« »` with non-breaking spaces
  inside, and non-breaking spaces before `: ; ! ?`. Use `₪` formatted with `fr-FR` number rules
  (comma decimal separator, non-breaking thousands separator).
- The French column for the terms above:

| English | French | Notes |
| --- | --- | --- |
| Pension | pension (פנסיה) | Same word; keep the Hebrew on first use in trust pages. |
| Provident fund | kupat gemel (קופת גמל) | Not `fonds de prévoyance`. |
| Study fund | keren hishtalmut (קרן השתלמות) | Not `fonds d’études`. |
| Credit point | point de crédit (נקודת זיכוי) | Plural: `points de crédit`. |
| VAT | TVA (מע״מ) | Use `TVA`; spell out `taxe sur la valeur ajoutée` once in legal text. |
| Income tax | impôt sur le revenu (מס הכנסה) | |
| National Insurance | Bituah Leumi (ביטוח לאומי) | Keep the institution name. |
| Severance pay | indemnité de licenciement (פיצויי פיטורים) | |
| Mortgage | prêt hypothécaire (משכנתה) | Use `prêt hypothécaire` for the product. |

Every source-string change must ship its French update in the same change; the parity and review
gates fail instead of showing partial French.
