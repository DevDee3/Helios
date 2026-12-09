import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

const messages: Record<string, string> = {
  WallSealed: "This wall has sealed. Nobody new can join.",
  WallMatured: "The term is complete. Withdraw instead.",
  WallNotMatured: "The term has not finished yet.",
  AlreadyJoined: "This address has already joined this wall.",
  NotHolding: "This address is not holding in this wall.",
  InvalidStake: "That amount is below the wall's minimum.",
  InvalidName: "Use a name of 1 to 32 characters.",
  TokenNotListed: "New walls cannot use that stock right now.",
  PayoutBelowMinimum: "The wall changed while you were signing. Check the new figures and try again.",
  PolicyForbids: "The token issuer's transfer rules block this transfer.",
  ContractPaused: "The token issuer has paused transfers. Try again once they resume.",
  InsufficientBalance: "You do not hold enough of this token.",
  InsufficientAllowance: "The approval did not cover this amount. Try again.",
  ERC20InsufficientBalance: "You do not hold enough of this token.",
  ERC20InsufficientAllowance: "The approval did not cover this amount. Try again.",
  TooSoon: "You already claimed today. Come back in 24 hours.",
};

export function explain(error: unknown): string {
  if (error instanceof BaseError) {
    if (/FAILED_TIMEOUT|relay.*timed out|transaction relay.*timeout/i.test(error.message)) {
      return "Your wallet relay timed out. Reconnect your wallet and try again.";
    }
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return "Cancelled in your wallet.";
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name) return messages[name] ?? `The transaction would fail (${name}).`;
    }
    if (/insufficient funds/i.test(error.message)) return "You need a little ETH on this network to pay gas.";
    return error.shortMessage;
  }
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}
