import type { SignedXrpTransaction, XrpTransaction } from "./XrpTransaction";

/**
 * Result of the XRP sign flow: what the device produced for one transaction.
 * The provider attaches the signature to the transaction before returning it
 * to the dApp.
 */
export interface XrpSignatureResult {
  /** DER-encoded ECDSA signature returned by the XRP app. */
  xrpSignature: Uint8Array;
  /** Public key (hex) the device signed with: the transaction's `SigningPubKey`. */
  signingPubKey: string;
}

/**
 * Results the XRP sign flow can emit. Owned by the XRP package; the shared
 * `SignedResults` transport union derives from it via the registry augmentation
 * below, so core never depends on this package.
 */
export type XrpSignedResult = XrpSignatureResult | SignedXrpTransactionResult;

// What sign() ends with. Wrapped so the sign flow does not take it for a
// broadcast result (those carry a top-level `hash`) and track it as pending.
export interface SignedXrpTransactionResult {
  signedXrpTransaction: SignedXrpTransaction;
  unsignedXrpTransaction: XrpTransaction;
}

export function isSignedXrpTransactionResult(
  result: unknown,
): result is SignedXrpTransactionResult {
  return (
    !!result && typeof result === "object" && "signedXrpTransaction" in result
  );
}

export function isXrpSignatureResult(
  signatureResult: unknown,
): signatureResult is XrpSignatureResult {
  return (
    !!signatureResult &&
    typeof signatureResult === "object" &&
    "xrpSignature" in signatureResult &&
    "signingPubKey" in signatureResult
  );
}

declare module "@ledgerhq/ledger-wallet-provider-core" {
  interface SignedResultRegistry {
    xrp: XrpSignedResult;
  }
}
