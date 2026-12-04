# Examples

## Example 1: Extract duplicated validation logic without altering behavior

Input: "Refactor `src/validator.mjs` to extract the repeated header parsing logic without changing any outputs or error messages."

Output:
- Refactored Scope & Structural Changes: Extracted `parseHeaderLines()` in `src/validator.mjs`; removed 3 duplicated blocks while keeping all exports and error messages identical.
- Preserved Invariants: All public exports, return shapes, and error codes unchanged.
- Verification Evidence: `node --test tests/unit/test-validator.mjs` (18/18 pass before and after refactor).
