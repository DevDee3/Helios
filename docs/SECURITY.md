# Security

**Helios is unaudited hackathon software.** Treat every deployment as an experiment.

## Reporting a vulnerability

Please do not open a public issue. Contact the maintainer privately (Dev Dee, via the contact on the GitHub profile that hosts this repo) with steps to reproduce. Expect an acknowledgement within a few days.

## Threat model

| Area | Design |
| --- | --- |
| Custody | `HeliosWalls` holds stock tokens for each wall. There is no admin withdrawal, no proxy and no upgrade path. |
| Owner powers | List tokens for **new** walls only (`Ownable2Step`). The owner cannot move funds, change fees or pause existing walls. |
| Pricing | No oracle. Accounting is in raw token units, so there is no price to manipulate. |
| Rounding | Spoils debt rounds up, pending spoils round down, fees round up. The contract never owes more than it holds. |
| Reentrancy | `ReentrancyGuardTransient` on every state-changing function. Checks-effects-interactions throughout. |
| Hostile tokens | Fee-on-transfer tokens are rejected by a balance-delta check. Listing is owner-gated. |
| Permit griefing | Permit calls are `try/catch`, so a front-run permit cannot block a join. |
| Slippage | `breakRanks(wallId, minPayout)` reverts if the payout is below `minPayout`. |
| Token controls | B20 pause and blocklist can block transfers of a listed token. Only list tokens whose issuer you trust. |

## Known limits

- A listed token's issuer can pause it or blocklist addresses (B20 transfer policies). A wall holding that token inherits those controls.
- Time-based phases use `block.timestamp`, which can drift by seconds. Minimum windows are 5 and 10 minutes for this reason.
- The owner of a mainnet deployment should be a multisig.

## Verification performed

Foundry unit, fuzz and invariant tests (60) on mock and live B20 precompiles, full line coverage of `HeliosWalls.sol`, `solhint` clean, `slither` clean with documented, narrowly scoped suppressions. None of this replaces an audit.

## Before mainnet

1. Get an independent audit.
2. Use a multisig as `OWNER`; ownership transfer is two-step, so accept it from the multisig.
3. List only B20 tokens you have verified with `isB20Initialized`.
4. Start with small caps and a short pilot.
