import {
  type Account,
  type PendingTransaction,
} from "@ledgerhq/ledger-wallet-provider-core";
import { ReactiveController, ReactiveControllerHost } from "lit";
import { Subscription } from "rxjs";

import { CoreContext } from "../../../context/core-context";
import type { LanguageContext } from "../../../context/language-context";
import { belongsToAccount } from "../../../shared/pending-transaction-account-filter";
import type { TransactionConfirmationNotification } from "../../../types/transaction-confirmation-notification";
import { I18nTooltip, type TooltipState } from "./floating-button-i18n-tooltip";

const MODAL_OPEN_EVENT = "ledger-core-modal-open";
const MODAL_CLOSE_EVENT = "ledger-core-modal-close";
/**
 * Single "the FB can take over now" cue. Fires at morph-landed for
 * morph closes and at animation-complete for regular closes — see
 * `RootNavigationComponent#handleModalCloseFinished`.
 */
const MODAL_CLOSE_FINISHED_EVENT = "ledger-core-modal-close-finished";

const TOOLTIP_DISMISS_DELAY_MS = 300;
const POST_CLOSE_APPEARANCE_DELAY_MS = 500;

export class FloatingButtonController implements ReactiveController {
  host: ReactiveControllerHost;
  private contextSubscription: Subscription | undefined = undefined;
  private pendingTxSubscription: Subscription | undefined = undefined;
  isConnected = false;
  pendingTransactionCount = 0;
  postClosePendingTooltipOpen = false;
  validatedCelebrationOpen = false;
  validatedCount = 0;
  failedCount = 0;
  frozenBadgeCount: number | null = null;
  dismissingTooltipContent: string | null = null;

  private _modalIsOpen = false;
  private _modalCloseAnimationInProgress = false;
  private _pendingIncreasedWhileModalOpen = false;
  private _previousPendingCount: number | undefined;
  private _dismissTimer: ReturnType<typeof setTimeout> | null = null;
  private _postCloseTimer: ReturnType<typeof setTimeout> | null = null;
  // One selected account per chain: a transaction signed on XRP must show
  // while the UI displays the Ethereum account.
  private _selectedAccounts: Account[] = [];
  private _latestPendingTxs: PendingTransaction[] = [];

  constructor(
    host: ReactiveControllerHost,
    private readonly core: CoreContext,
    private readonly transactionConfirmationNotification: TransactionConfirmationNotification = "tooltip",
  ) {
    this.host = host;
    this.host.addController(this);
  }

  hostConnected() {
    this.updateConnectionState();
    this.subscribeToContext();
    this.subscribeToPendingTransactions();
    window.addEventListener(MODAL_OPEN_EVENT, this.handleModalOpen);
    window.addEventListener(MODAL_CLOSE_EVENT, this.handleModalClose);
    window.addEventListener(
      MODAL_CLOSE_FINISHED_EVENT,
      this.handleModalCloseFinished,
    );
  }

  hostDisconnected(): void {
    window.removeEventListener(MODAL_OPEN_EVENT, this.handleModalOpen);
    window.removeEventListener(MODAL_CLOSE_EVENT, this.handleModalClose);
    window.removeEventListener(
      MODAL_CLOSE_FINISHED_EVENT,
      this.handleModalCloseFinished,
    );
    this.contextSubscription?.unsubscribe();
    this.pendingTxSubscription?.unsubscribe();
    this.validatedCelebrationOpen = false;
    this.validatedCount = 0;
    this.failedCount = 0;
    this.clearDismissTimer();
    this.clearPostCloseTimer();
  }

  get hasPending(): boolean {
    return this.pendingTransactionCount > 0;
  }

  get needsTooltip(): boolean {
    return this.hasPending || this.validatedCelebrationOpen;
  }

  get modalIsOpen(): boolean {
    return this._modalIsOpen;
  }

  private get tooltipState(): TooltipState {
    return {
      dismissingContent: this.dismissingTooltipContent,
      celebrationOpen: this.validatedCelebrationOpen,
      validatedCount: this.validatedCount,
      failedCount: this.failedCount,
      postCloseTooltipOpen: this.postClosePendingTooltipOpen,
      pendingCount: this.pendingTransactionCount,
    };
  }

  getTooltipContent(
    languages: LanguageContext | undefined,
    delayTooltipOpen: boolean,
  ): { content: string; isControlled: boolean } {
    return new I18nTooltip(
      languages?.currentTranslation?.common?.floatingButton,
    ).resolve(this.tooltipState, { delayTooltipOpen });
  }

  handleTooltipAutoHide(languages: LanguageContext | undefined): void {
    if (this.validatedCelebrationOpen) {
      this.clearValidatedCelebration();
      return;
    }
    this.dismissingTooltipContent = new I18nTooltip(
      languages?.currentTranslation?.common?.floatingButton,
    ).newTransactionPending;
    this.clearPostClosePendingTooltip();
    this.clearDismissTimer();
    this._dismissTimer = setTimeout(() => {
      this.dismissingTooltipContent = null;
      this._dismissTimer = null;
      this.host.requestUpdate();
    }, TOOLTIP_DISMISS_DELAY_MS);
  }

  clearPostClosePendingTooltip(): void {
    this.postClosePendingTooltipOpen = false;
    this.host.requestUpdate();
  }

  clearValidatedCelebration(): void {
    this.validatedCelebrationOpen = false;
    this.validatedCount = 0;
    this.failedCount = 0;
    this.frozenBadgeCount = null;
    this.host.requestUpdate();
  }

  private clearDismissTimer(): void {
    if (this._dismissTimer) {
      clearTimeout(this._dismissTimer);
      this._dismissTimer = null;
    }
  }

  private clearPostCloseTimer(): void {
    if (this._postCloseTimer) {
      clearTimeout(this._postCloseTimer);
      this._postCloseTimer = null;
    }
  }

  private readonly handleModalOpen = (): void => {
    this._modalIsOpen = true;
    this._modalCloseAnimationInProgress = false;
    this.host.requestUpdate();
  };

  private readonly handleModalClose = (): void => {
    this._modalIsOpen = false;
    this._modalCloseAnimationInProgress = true;
    const shouldShowPostClose =
      this._pendingIncreasedWhileModalOpen && this.pendingTransactionCount > 0;
    this._pendingIncreasedWhileModalOpen = false;

    if (shouldShowPostClose) {
      this.clearPostCloseTimer();
      this._postCloseTimer = setTimeout(() => {
        this._postCloseTimer = null;
        this.postClosePendingTooltipOpen = true;
        this.host.requestUpdate();
      }, POST_CLOSE_APPEARANCE_DELAY_MS);
    } else {
      this.host.requestUpdate();
    }
  };

  private readonly handleModalCloseFinished = (): void => {
    this._modalCloseAnimationInProgress = false;
    this.host.requestUpdate();
  };

  private subscribeToContext() {
    if (this.contextSubscription) {
      this.contextSubscription.unsubscribe();
    }

    this.contextSubscription = this.core.observeContext().subscribe((ctx) => {
      this.updateConnectionState();
      this.handleSelectedAccountsChange([...ctx.selectedAccounts.values()]);
      this.host.requestUpdate();
    });
  }

  private handleSelectedAccountsChange(nextAccounts: Account[]): void {
    const identity = (accounts: Account[]) =>
      accounts
        .map(({ freshAddress, currencyId }) => `${currencyId}:${freshAddress}`)
        .sort()
        .join(",");

    if (identity(nextAccounts) === identity(this._selectedAccounts)) return;

    this._selectedAccounts = nextAccounts;

    this._previousPendingCount = undefined;
    this._pendingIncreasedWhileModalOpen = false;
    this.postClosePendingTooltipOpen = false;
    this.validatedCelebrationOpen = false;
    this.validatedCount = 0;
    this.failedCount = 0;
    this.frozenBadgeCount = null;

    this.pendingTransactionCount = this.countForSelectedAccount(
      this._latestPendingTxs,
    );
  }

  // Core settles the tracking state before it drops the transaction from the
  // pending list, so the outcome is already known here.
  private countFailedSettled(
    previousTxs: PendingTransaction[],
    txs: PendingTransaction[],
  ): number {
    const stillPending = new Set(txs.map((tx) => tx.hash));
    return previousTxs.filter(
      (tx) =>
        this.belongsToSelectedAccounts(tx) &&
        !stillPending.has(tx.hash) &&
        this.settledState(tx.hash) === "failed",
    ).length;
  }

  private settledState(hash: string): string | undefined {
    let state: string | undefined;
    this.core
      .observeBroadcastedTransaction(hash)
      .subscribe((tracking) => (state = tracking.state))
      .unsubscribe();
    return state;
  }

  get finalVariant(): "validated" | "failed" {
    return this.failedCount > 0 ? "failed" : "validated";
  }

  private belongsToSelectedAccounts(tx: PendingTransaction): boolean {
    return this._selectedAccounts.some((account) =>
      belongsToAccount(tx, account),
    );
  }

  private countForSelectedAccount(txs: PendingTransaction[]): number {
    return txs.filter((tx) => this.belongsToSelectedAccounts(tx)).length;
  }

  private subscribeToPendingTransactions() {
    if (this.pendingTxSubscription) {
      this.pendingTxSubscription.unsubscribe();
    }

    this.pendingTxSubscription = this.core
      .observePendingTransactions()
      .subscribe((txs) => {
        const previousTxs = this._latestPendingTxs;
        this._latestPendingTxs = txs;
        const nextCount = this.countForSelectedAccount(txs);
        const previousCount = this._previousPendingCount;

        this.pendingTransactionCount = nextCount;

        if (this.shouldShowValidatedCelebration(previousCount, nextCount)) {
          this.frozenBadgeCount = previousCount;
          this.validatedCelebrationOpen = true;
          this.validatedCount = previousCount - nextCount;
          this.failedCount = this.countFailedSettled(previousTxs, txs);
          this.postClosePendingTooltipOpen = false;
        }

        if (
          this.isConnected &&
          this._modalIsOpen &&
          (previousCount === undefined || nextCount > previousCount)
        ) {
          this._pendingIncreasedWhileModalOpen = true;
        }

        this._previousPendingCount = nextCount;
        this.host.requestUpdate();
      });
  }

  private shouldShowValidatedCelebration(
    previousCount: number | undefined,
    nextCount: number,
  ): previousCount is number {
    if (this.transactionConfirmationNotification !== "tooltip") {
      return false;
    }

    return (
      previousCount !== undefined &&
      previousCount > 0 &&
      nextCount < previousCount
    );
  }

  private updateConnectionState() {
    const selectedAccount = this.core.getActiveSelectedAccount();
    const nextConnected =
      selectedAccount !== null && selectedAccount !== undefined;

    if (!nextConnected) {
      this._previousPendingCount = undefined;
      this._pendingIncreasedWhileModalOpen = false;
      this.postClosePendingTooltipOpen = false;
      this.validatedCelebrationOpen = false;
      this.validatedCount = 0;
    }

    this.isConnected = nextConnected;
  }

  get shouldShow(): boolean {
    return (
      this.isConnected &&
      !this._modalIsOpen &&
      !this._modalCloseAnimationInProgress
    );
  }
}
