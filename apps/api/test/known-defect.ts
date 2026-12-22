import { it } from "vitest";

/** QA_STRICT=1 runs known defects as ordinary tests: each one still open fails with its real message. */
const STRICT = process.env.QA_STRICT === "1";

/**
 * A defect listed in docs/QA-FINDINGS.md. `arrange` drives the app and must succeed; it returns a function
 * with the assertions of the CORRECT behaviour. While the defect is open those assertions fail and the test
 * passes. Once it is fixed the test fails, asking to turn it into an ordinary `it` (and close the finding).
 * An error in `arrange`, or anything but a failed assertion, fails the test: a broken test proves nothing.
 */
export function knownDefect(id: string, correct: string, arrange: () => Promise<() => void | Promise<void>>) {
  it(`[${id}] ${correct}${STRICT ? "" : " (known defect, still open)"}`, async () => {
    const assertCorrect = await arrange();
    if (STRICT) return assertCorrect();
    try {
      await assertCorrect();
    } catch (e) {
      if ((e as Error)?.name === "AssertionError") return;
      throw e;
    }
    throw new Error(`${id} looks fixed: replace knownDefect(...) with it(...) and mark it closed in docs/QA-FINDINGS.md`);
  });
}
