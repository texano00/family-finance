# i18n Catalog Contract

**Date**: 2026-11-21 | **Plan**: [plan.md](../plan.md) | **Spec**: [spec.md](../spec.md)

## Files

| Path | Role |
|---|---|
| `messages/en.json` | Source of truth; its keys define the `Messages` type |
| `messages/it.json` | Must mirror the key set exactly |
| `src/i18n/config.ts` | `locales = ['it','en']`, `defaultLocale = 'en'` |
| `src/i18n/request.ts` | Locale resolution (account → cookie → `Accept-Language` → default) |
| `scripts/check-i18n.ts` | CI validation; exits non-zero on any violation |

## Message syntax

ICU. Supported constructs: plain text, interpolation `{name}`, `plural`, `select`. No HTML inside
messages; rich text is composed in components.

```json
{
  "members": {
    "count": "{count, plural, one {# membro} other {# membri}}",
    "removeConfirm": "Rimuovere {name}? Le spese passate restano nei bilanci."
  },
  "mortgage": {
    "basis": {
      "label": "Divisione",
      "principalOnly": "Solo capitale",
      "totalCost": "Capitale e interessi"
    }
  }
}
```

## Key rules

- Namespaces: `common`, `nav`, `auth`, `family`, `members`, `expenses`, `recurring`, `mortgage`,
  `dashboard`, `settings`, `validation`, `errors`, `emails`.
- Keys are lower camel case; never use a full sentence as a key.
- Reuse `common.*` for actions (`save`, `cancel`, `delete`, `back`, `retry`).
- Error messages map from stable API codes to `errors.<CODE>`; no error text is sent by the server
  for UI display.
- Money/date placeholders always receive already-formatted strings or raw minor units with an
  explicit formatter; messages never contain currency symbols or separators.

## Validation contract (`scripts/check-i18n.ts`)

| Check | Failure |
|---|---|
| Key sets identical between `en.json` and `it.json` | Fails, lists missing/extra keys |
| No empty or whitespace-only value | Fails |
| Every message parses as valid ICU | Fails with key and parser error |
| Interpolation arguments match per key | Fails with key and differences |
| Every key is referenced from `src/**` | Fails (dead key) |
| Type check of `t()` calls against the derived type | Fails at `tsc` |

CI fails the build on any violation (FR-008).

## Runtime behavior

- Locale is resolved once per request and passed to the provider; components never re-detect it.
- Missing message at runtime → English value, warning logged with the key; never a raw key.
- Unknown locale cookie → ignored, normal negotiation proceeds.
- Locale switch updates the provider state immediately; no navigation and no remount of form state.

## Formatting helpers

| Function | Contract |
|---|---|
| `formatMoney(minor, currency, locale)` | Uses the family currency, never the locale currency |
| `formatDate(isoDate, locale)` | Calendar date, locale ordering, no timezone shift |
| `formatPercent(basisPoints, locale)` | Locale decimal separator; input stays integer |
| `parseMoney(input, currency)` | Returns minor units; rejects excess precision |

## Email messages

`emails.invitation.subject`, `emails.invitation.body` exist in both catalogs. Rendering uses the
recipient's language when known, otherwise the inviter's. Message arguments: `family`, `inviter`,
`name`, `url`, `expiresInDays`.

## Adding a third language

1. Add the code to `locales` and the `Language` union.
2. Add `messages/<code>.json` mirroring the key set.
3. Add the entry to the language switcher labels.
4. Run the validation script and tests.

No screen code changes are required (FR-010).
