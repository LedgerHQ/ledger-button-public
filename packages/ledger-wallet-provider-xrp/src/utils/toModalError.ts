import { BroadcastTransactionRejectedError } from "@ledgerhq/ledger-wallet-provider-core";

import { XrpApiError } from "../model/XrpApiError";

// A node refusal shows as "Transaction rejected" with the node's reason.
export function toModalError(error: unknown): unknown {
  if (!(error instanceof XrpApiError) || error.engineResult === undefined) {
    return error;
  }
  return new BroadcastTransactionRejectedError(error.message, {
    reason: error.nodeMessage ?? error.engineResult,
  });
}
