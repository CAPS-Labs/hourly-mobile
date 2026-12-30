# AGENTS.md

## Repository overview

- This is an Expo/React Native mobile app for Hourly, written in strict TypeScript.
- Entry points: `App.tsx` for providers and `index.ts` for Expo registration.
- Runtime code is organized by responsibility:
  - `src/components/`: reusable UI
  - `src/screens/`: route-level screens
  - `src/navigation/`: React Navigation stacks and typed route lists
  - `src/context/`: app-wide auth and application state
  - `src/data/`: repositories and mock seed data
  - `src/domain/`: pure business rules and date/event helpers
  - `src/types/models.ts`: shared domain types
  - `src/constants/`: shared design constants
- The app currently uses AsyncStorage-backed mock repositories. They are a stand-in for the future server; preserve their public interfaces so a repository adapter can replace the implementation later.

## Working agreements

- Work on a new branch for every edit. Follow the repository convention:
  - Branch names: `scope/description`
  - Pull request titles: `type(scope): description`
- Keep changes small and logically grouped. The commit guide asks for present-tense imperative commit messages that describe the files/components changed and what changed.
- All commit messages drafted by an AI agent should end with a message indicating that the commit was co-authored by an AI agent. For example: `Co-authored by Buffy, the CodeBuff AI coding agent`.
- Submit code changes through a PR. PRs must be reviewed and approved before merging.
- If a change introduces or removes any dependencies, clearly list each dependency added or removed in the PR description.
- Do not alter unrelated code or formatting. Preserve existing behavior unless the task explicitly requires a behavior change.
- Read `CONTRIBUTING.md` and follow its guidelines and requirements for contributions.
- Use branch protection and required CI where repository settings allow it. Do not merge with failing checks or bypass review controls for normal changes.
- Apply least privilege to development credentials, automation, tokens, and repository/workflow permissions. Never use personal production credentials for development or CI.
- Treat security-critical changes as threat-model changes. Before editing auth, authorization, persistence, QR/deep-link handling, or server communication, document the trusted boundary and identify the expected attacker and failure modes.

## Before editing

- Identify the exact provider, repository, domain helper, navigation route, and screen affected.
- Trace the relevant state flow end to end:
  - auth/session state starts in `src/context/AuthContext.tsx`
  - shared organization state starts in `src/context/AppStateContext.tsx`
  - persistent data interfaces live under `src/data/`
  - role and project rules live under `src/domain/access.ts`
- Prefer existing helpers and patterns over duplicating logic, especially for access checks, dates, calendar filtering, and navigation params.
- Keep UI and domain concerns separate: screens render state and call context actions; pure rules belong in `src/domain/`.

## TypeScript and React Native conventions

- Maintain strict type safety. The project enables `strict` in `tsconfig.json`; do not weaken it or add `any`.
- Use explicit named types or interfaces for function inputs and exported state shapes. Existing code uses `type` extensively.
- Type navigation param lists and use them with the appropriate React Navigation hooks:
  - root/tab stacks: `src/navigation/`
  - stack navigation props: `NativeStackNavigationProp`
  - tab parent navigation: `BottomTabNavigationProp`
- Do not assume `route.params` exists. Follow the nullable/default-param patterns already used by route param lists.
- Use function components and hooks. Import React where the file uses JSX/hooks, as the existing codebase does.
- Access shared state through `useAuth()` and `useAppState()` instead of reaching into providers or repositories from screens.
- Use `StyleSheet.create` for screen/component styles. Use `Colors` from `src/constants/colors.ts` for shared colors rather than introducing ad hoc palette constants.
- Use the existing dark theme and compact mobile layout patterns. Match existing spacing, typography, radius, and pressed-state behavior.
- Preserve accessibility. Interactive controls should use `Pressable`, `accessibilityRole`, and `accessibilityLabel` where appropriate. Meaningful non-button rows may need an accessibility role.
- Keep date and time values as ISO timestamp strings in models. Derive display labels through `src/domain/dates.ts`; do not duplicate formatting in screens.
- Use platform guards only when behavior genuinely differs across platforms, and keep web behavior aware of navigation and loading gates.

## Authentication and secrets

- Never hard-code passwords, enrollment/admin codes, API keys, signing keys, refresh tokens, or authorization-granting secrets in source or configuration.
- Mock credentials and mock accounts may exist only in explicit development/test builds. Document their mock status, prevent them from being distributed in production builds, and keep mock privileges separate from real authorization.
- Real authentication must use server-issued, short-lived, revocable credentials. On sign-out or role/organization changes, revoke or invalidate the server session and discard local credentials.
- Store access and refresh tokens in iOS Keychain or Android Keystore-backed secure storage, never in AsyncStorage or ordinary application preferences. Use platform secure-storage APIs with appropriate accessibility and backup behavior.
- Refresh sessions on foreground or before expiration when a backend exists. Do not extend session lifetime without a server validation; invalidate expired, denied, abandoned, or revoked sessions.
- Treat QR payloads, deep links, hostnames, and returned account data as untrusted inputs. Verify any server-issued or authorization-granting payload cryptographically or through a server API before granting access.
- Do not log credentials, tokens, enrollment codes, refresh data, personal information, or complete payloads. Use non-sensitive correlation identifiers and explicit redaction.
- Production network communication must use HTTPS. Validate canonical hostnames and certificates using the platform trust store; do not disable certificate validation or accept arbitrary user-provided hosts.
- Use secure, HTTP-only, same-site appropriate mechanisms for web sessions if web authentication is introduced. Never place bearer secrets in URLs or query strings.

## State, persistence, and repositories

- Screens and context providers should call repository interfaces rather than reading/writing AsyncStorage directly.
- Repository implementations must:
  - validate or safely normalize stored JSON
  - separate one-time seed fallback from a failed read
  - serialize writes to prevent stale or out-of-order updates
  - report failures to callers instead of silently losing edits
- Preserve the repository contract while implementing future server adapters. Repository names and return types should remain stable unless the task explicitly changes the data model.
- Do not treat a corrupted or failed persistent read as an empty store in ways that overwrite recoverable data.
- Classify persisted fields before storage. Encrypt sensitive PII, authentication, and membership data using platform secure storage or a well-maintained encrypted database. Do not put secrets or bearer credentials in AsyncStorage.
- Exclude highly sensitive local data from platform backups where recovery is unsafe or not required. Define bounded retention and explicit deletion behavior for sessions, notices, registrations, attendance, and account removals.
- Implement data migration and account-switch protection so an old organization or user cannot receive another user's local state. On logout, clear only the intended account-sensitive cache and revoke server-side state.
- Keep IDs and source-of-truth fields in the models. For example:
  - opportunity `startsAt`/`endsAt` define the event time
  - attendance belongs in `signedUpIds`
  - one project membership status is the source of project access
- Update derived values from source data rather than storing competing copies.
- Keep async mutations failure-aware. Context methods that persist changes must return or surface an error message instead of reporting success after a failed write.

## Input validation and data boundaries

- Validate all external inputs at the trust boundary: names, route parameters, QR/deep-link payloads, hostnames, codes, numeric values, dates, and persisted JSON.
- Use strict schemas and explicit limits for length, character set, numeric range, date validity, and required/optional fields. Reject malformed input rather than coercing or partially accepting it.
- Canonicalize hostnames before use. Production hosts must resolve to approved HTTPS endpoints and must not accept arbitrary schemes, credentials, ports, private-address targeting, or redirect targets unless intentionally configured and verified.
- Require exact code format and length after normalization. Define expiration and one-time/reuse behavior on the server, and revalidate server-side on redemption.
- Never place authorization decisions or tenant identity solely in client-provided role or user IDs. Verify server-side identity and organization/project/object ownership on every request.
- Return generic client-facing errors for authentication and authorization failures. Keep detailed diagnostics in non-sensitive logs available only to authorized operators.
- Escape or safely render untrusted text according to React Native conventions; do not interpret stored names or notes as markup, executable code, shell commands, or navigation routes.

## Domain and authorization rules

- Keep authorization decisions in `src/domain/access.ts` or another pure domain module, not duplicated as screen-specific conditions.
- `isAdmin` and `canManageProject` are UI/state rules, not evidence that a future server is secure. Any real backend must enforce equivalent authorization server-side.
- Preserve role boundaries:
  - organization admins manage organization-wide data
  - project coordinators manage only projects they coordinate
  - members can only perform member actions
- The auth gate and tab shell must remain protected against stale route history. Route containers are intentionally keyed by auth state, and active-only screens must remain behind the auth gate.
- Do not show restricted project or organization data solely because a component was mounted. Visibility and mutation rules must use the existing domain functions.
- Every backend adapter and server route must authenticate the caller and enforce authorization independently for each object and action.
- Deny by default and verify organization membership, project membership/coordinator status, and resource ownership in the backend. Do not rely on hidden routes, hidden buttons, or client-supplied role/user IDs.
- Enforce tenant isolation for every organization-scoped repository and API query. Add negative tests for cross-user, cross-project, and cross-organization reads and mutations.

## UI implementation

- Reuse components and patterns before creating new variants.
- Keep loading, retry, empty, disabled, and failed states explicit.
- Do not allow mutations while the calendar or required persisted data is not ready.
- For new modals:
  - expose a visible state and close callback
  - handle pressed states and dismiss behavior consistently
  - avoid losing unsaved edits or reporting success before persistence
- Keep organization-wide events distinct from project shifts. An organization-wide event has `projectId: null`. Unlike project shifts, events do not have spots for users to sign up.
- Calendar and event labels must be derived from `Opportunity.startsAt` and `endsAt`.
- Preserve the app's existing bottom-tab and nested-stack behavior. Use nested navigation params correctly and avoid navigation calls that bypass typed route names.

## Testing and validation

- There is currently no test runner or lint script in `package.json`; introducing one is required for meaningful security and regression coverage rather than optional.
- Before the first merge of new testing infrastructure, add a normal test script and configure CI to run it.
- For every change, at minimum run the applicable checks:
  - `npm ci`
  - `npx tsc --noEmit`
  - the repository test suite once one is configured
- For dependency changes, also run `npm audit --omit=dev` and review the lockfile, package provenance, change scope, licenses, and transitive dependencies.
- For authentication or authorization changes, add focused tests for:
  - session restore, expiration, sign-out, and denied/abandoned requests
  - role boundaries and organization/project/object ownership
  - cross-user, cross-project, and cross-organization negative access
  - malformed, oversized, expired, reused, and invalid QR/deep-link payloads
  - corrupted persisted JSON and failed read/write behavior
- Run static analysis and secret/dependency scanning in CI. For GitHub Actions, pin third-party actions to immutable commit SHAs and grant only the permissions each workflow needs.
- Keep CI checks required for protected branches. Do not approve or merge bypassing required checks, review, or branch protection except for a documented, temporary, security-reviewed exception.
- Add or run the smallest relevant Expo validation available for the changed surface:
  - `npm run web` for web/platform behavior
  - `npm run android` or `npm run ios` when the change depends on native behavior
- Prefer targeted tests for domain and repository behavior if testing tooling is introduced. Test observable rules and failure paths, not implementation constants.
- If code is changed in a part of the app with no existing automated coverage, add focused coverage for the behavior introduced or fixed rather than broad snapshot tests.
- Report validation commands and any failures explicitly.

## Change checklist

Before finishing:

- [ ] The change is scoped to the requested feature or fix.
- [ ] Strict TypeScript passes: `npx tsc --noEmit`.
- [ ] New state updates preserve source-of-truth and persistence rules.
- [ ] Role and project access rules remain centralized.
- [ ] Navigation route names and param types are correct.
- [ ] Loading, empty, failure, and retry states remain usable.
- [ ] Pressable controls have reasonable accessibility labels/roles.
- [ ] Shared colors and date formatting are reused.
- [ ] No secrets or generated credential values are committed.
- [ ] Authentication and authorization follow server-side enforcement and least privilege.
- [ ] External inputs are schema-validated and limits/canonicalization are enforced.
- [ ] Sensitive persisted fields use secure storage and account/tenant isolation.
- [ ] Dependency lockfiles are reviewed and audit/secret/SAST checks pass.
- [ ] Security-negative tests cover authorization, malformed payloads, and persistence failures.
- [ ] The final summary identifies changed files and validation performed.
