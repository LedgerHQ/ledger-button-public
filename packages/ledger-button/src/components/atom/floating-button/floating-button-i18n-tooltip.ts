import type { Translation } from "../../../context/constants/languages";

type FloatingButtonTranslation = Translation["common"]["floatingButton"];

export type TooltipState = {
  dismissingContent: string | null;
  celebrationOpen: boolean;
  validatedCount: number;
  failedCount: number;
  postCloseTooltipOpen: boolean;
  pendingCount: number;
};

export class I18nTooltip {
  constructor(
    private readonly translation?: Partial<FloatingButtonTranslation>,
  ) {}

  get newTransactionPending(): string {
    return this.translation?.newTransactionPending ?? "New transaction pending";
  }

  resolve(
    state: TooltipState,
    { delayTooltipOpen }: { delayTooltipOpen: boolean },
  ): { content: string; isControlled: boolean } {
    const isControlled =
      (state.celebrationOpen && !delayTooltipOpen) ||
      state.postCloseTooltipOpen;

    let content: string;
    if (state.dismissingContent) {
      content = state.dismissingContent;
    } else if (state.celebrationOpen && state.failedCount > 0) {
      content = this.failed(state.failedCount);
    } else if (state.celebrationOpen && state.validatedCount > 0) {
      content = this.validated(state.validatedCount);
    } else if (state.postCloseTooltipOpen) {
      content = this.newTransactionPending;
    } else {
      content = this.pending(state.pendingCount);
    }

    return { content, isControlled };
  }

  private pending(count: number): string {
    return this.formatContent(
      count,
      this.translation?.pendingTransactionsHoverOne ??
        "You have 1 pending transaction",
      this.translation?.pendingTransactionsHover ??
        "You have {count} pending transactions",
    );
  }

  private validated(count: number): string {
    return this.formatContent(
      count,
      this.translation?.transactionsValidatedOne ??
        "1 transaction has been validated",
      this.translation?.transactionsValidatedOther ??
        "{count} transactions have been validated",
    );
  }

  private failed(count: number): string {
    return this.formatContent(
      count,
      this.translation?.transactionsFailedOne ?? "1 transaction has failed",
      this.translation?.transactionsFailedOther ??
        "{count} transactions have failed",
    );
  }

  private formatContent(count: number, one: string, other: string): string {
    return count === 1 ? one : other.replace("{count}", String(count));
  }
}
