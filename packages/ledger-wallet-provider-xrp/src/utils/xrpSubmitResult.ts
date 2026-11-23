import type { BroadcastResponse } from "@ledgerhq/ledger-wallet-provider-core";
import {
  isCoinServiceBroadcastResponse,
  isRippledResponse,
} from "@ledgerhq/ledger-wallet-provider-core";

import {
  XrpSubmitFailedError,
  XrpTransactionFailedError,
} from "../model/XrpApiError";

/**
 * Preliminary results of XRPL `submit` that mean the transaction was taken:
 * `tesSUCCESS` (applied to the open ledger) and `terQUEUED` (held in the
 * node's queue, to be applied in a later ledger). Both are provisional: only
 * a validated ledger makes them final.
 */
const ACCEPTED_ENGINE_RESULTS: ReadonlySet<string> = new Set([
  "tesSUCCESS",
  "terQUEUED",
]);

/**
 * Throws unless the node accepted or queued the transaction:
 *
 * - {@link XrpTransactionFailedError} for `tec*`: applied as a failure, so the
 *   transaction is in the ledger and its fee is charged;
 * - {@link XrpSubmitFailedError} for every other result (`tem*`, `tef*`,
 *   `tel*`, other `ter*`) and for unreadable responses: not applied.
 */
export function assertSubmitAccepted(
  response: BroadcastResponse,
  hash: string,
): void {
  if (isCoinServiceBroadcastResponse(response)) {
    return;
  }
  if (!isRippledResponse(response)) {
    throw new XrpSubmitFailedError("unexpected response");
  }

  const { status, error, error_message, engine_result, engine_result_message } =
    response.result;

  if (status === "error") {
    throw new XrpSubmitFailedError(
      String(error_message ?? error ?? "unknown error"),
    );
  }
  if (typeof engine_result !== "string") {
    throw new XrpSubmitFailedError("response has no engine_result");
  }
  if (ACCEPTED_ENGINE_RESULTS.has(engine_result)) {
    return;
  }

  const message =
    typeof engine_result_message === "string"
      ? engine_result_message
      : undefined;
  if (engine_result.startsWith("tec")) {
    throw new XrpTransactionFailedError(hash, engine_result, message);
  }
  throw new XrpSubmitFailedError(
    message ? `${engine_result}: ${message}` : engine_result,
    engine_result,
  );
}
