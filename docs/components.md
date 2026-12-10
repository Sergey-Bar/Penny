# Component catalogue

The shared primitives live in `src/components/ui`; area components live in
`src/components/<area>`. A new surface should reuse a primitive before adding a local copy.
Interactive components need a test; a loading, empty, error and stale state use the shared
`data-state` and `empty-state` primitives.

## Primitives

| Component        | Use                                                        |
| ---------------- | ---------------------------------------------------------- |
| `button`         | Primary, secondary, ghost and destructive actions          |
| `icon-button`    | Icon-only action with an accessible label                  |
| `input`          | Text, number and search fields                             |
| `num-field`      | Numeric field with a unit and a step                       |
| `number-field`   | Localized numeric entry                                    |
| `select`         | Single choice from a list                                  |
| `segmented`      | Two-to-five mutually exclusive choices                     |
| `switch`         | Immediate on/off setting                                   |
| `label`          | A field label bound to its control                         |
| `card`           | Surface with a title, body and optional action             |
| `table`          | Data table with the shared header and row styles           |
| `tabs`           | Tabbed sections with keyboard support                      |
| `dialog`         | Modal task or confirmation                                 |
| `sheet`          | Side panel for a longer task                               |
| `popover`        | Anchored detail or menu                                    |
| `dropdown-menu`  | Command menu                                               |
| `tooltip`        | Short explanation on hover/focus                           |
| `info-tip`       | Inline "what is this" explanation                           |
| `badge`          | Status or category label                                   |
| `category-icon`  | Category colour and icon                                   |
| `money`          | The one money formatter surface                            |
| `month-nav`      | Month navigation with a stable label                       |
| `page-hero`      | Page title, subtitle and actions                           |
| `stat-strip`     | A row of headline numbers                                  |
| `sparkline`      | Small trend line                                           |
| `skeleton`       | Loading placeholder                                        |
| `scroll-area`    | Bounded scroll region                                      |
| `separator`      | Visual divider                                             |
| `sidebar`        | App navigation                                             |
| `sonner`         | Toast surface                                              |
| `data-state`     | Loading, empty, error and stale wrapper                    |
| `empty-state`    | Empty or first-run state with the next action              |
| `dir-chevron`    | Direction-aware chevron for RTL/LTR                        |

## Area folders

| Area | Examples |
| ---- | -------- |
| `home` | home summary, next actions |
| `dashboard` | overview and trend cards |
| `transactions` | table, filters, edit sheet, split editor |
| `budget` | budget lines, period navigation |
| `planned` | planned and recurring items |
| `investments` | portfolio, holdings, trades |
| `fi` | FI and FIRE projections |
| `calculators` | public and in-app calculators |
| `insurance` | policy list and coverage |
| `pension` | pension report and gap |
| `settings` | connections, data, AI, Telegram, security |
| `setup` | first-run onboarding |
| `profiles` | household members and roles |
| `a11y` | skip link, focus helpers |
| `layout` | shell, header, navigation |
| `recap` | monthly recap story and card |
| `trash` | deleted transactions |
| `rules` | categorization rules and undo |
| `pip` | household agent panel |
| `ui` | the primitives above |

## Rules

- Copy in `he.json`, `en.json` and `ru.json`; no inline user-facing string.
- Design tokens only: no raw hex colour or arbitrary text size. `npm run check:tokens` enforces it.
- Keyboard order, focus, live regions and 200% zoom are part of the component test.
- A page uses one data-fetching pattern and one surface for one job (no duplicate dialog or page).
- `npm run test:coverage:components` and `npm run visual` are the UI gates.
