export type XrpApiErrorCode =
  "NOT_CONNECTED" | "AUTOFILL_FAILED" | "SUBMIT_FAILED" | "TRANSACTION_FAILED";

export type XrpApiErrorDetails = {
  /** XRPL result code (`tecUNFUNDED_PAYMENT`, `tefPAST_SEQ`, ...), when known. */
  readonly engineResult?: string;
  /** Transaction ID, once the transaction is signed. */
  readonly hash?: string;
  /** Whether the transaction fee is charged. Absent when that is not known. */
  readonly feeCharged?: boolean;
};

/** Typed error rejected by the dApp-facing XrpAPI methods. */
export class XrpApiError extends Error {
  public readonly engineResult?: string;
  public readonly hash?: string;
  public readonly feeCharged?: boolean;

  constructor(
    public readonly code: XrpApiErrorCode,
    message: string,
    details: XrpApiErrorDetails = {},
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "XrpApiError";
    this.engineResult = details.engineResult;
    this.hash = details.hash;
    this.feeCharged = details.feeCharged;
  }
}

export class XrpNotConnectedError extends XrpApiError {
  constructor() {
    super("NOT_CONNECTED", "No account selected");
  }
}

export class XrpAutofillFailedError extends XrpApiError {
  constructor(method: string, reason: string, options?: ErrorOptions) {
    super(
      "AUTOFILL_FAILED",
      `XRPL autofill failed (${method}): ${reason}`,
      {},
      options,
    );
  }

  static requestFailed(method: string, cause: unknown): XrpAutofillFailedError {
    return new XrpAutofillFailedError(method, requestFailureReason(cause), {
      cause,
    });
  }
}

/** The node did not take the transaction: it was never applied. */
export class XrpSubmitFailedError extends XrpApiError {
  constructor(reason: string, engineResult?: string, options?: ErrorOptions) {
    super(
      "SUBMIT_FAILED",
      `XRPL submit failed: ${reason}`,
      { engineResult },
      options,
    );
  }

  /**
   * The node may still have received the blob: resubmitting it is safe (same
   * hash, same `Sequence`).
   */
  static requestFailed(cause: unknown): XrpSubmitFailedError {
    return new XrpSubmitFailedError(requestFailureReason(cause), undefined, {
      cause,
    });
  }
}

/**
 * The node applied the transaction with a `tec*` result: it did not do what
 * was asked, but it is included in the ledger, so the fee is charged and the
 * `Sequence` used. Like every `submit` result, this is provisional until the
 * ledger is validated.
 */
export class XrpTransactionFailedError extends XrpApiError {
  constructor(
    hash: string,
    engineResult: string,
    engineResultMessage?: string,
  ) {
    const detail = engineResultMessage
      ? `${engineResult}: ${engineResultMessage}`
      : engineResult;
    super(
      "TRANSACTION_FAILED",
      `XRPL transaction ${hash} failed with ${detail} (fee charged)`,
      { hash, engineResult, feeCharged: true },
    );
  }
}

function requestFailureReason(cause: unknown): string {
  const detail = cause instanceof Error ? cause.message : String(cause);
  return `backend request failed: ${detail}`;
}
