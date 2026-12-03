// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {StdPrecompiles} from "base-std/StdPrecompiles.sol";

import {HeliosWalls} from "../src/HeliosWalls.sol";

/// @notice Base mainnet deployment: walls only, listing the stock tokens given in `STOCKS`.
/// @dev The contracts are unaudited. Read docs/SECURITY.md before running this.
///      OWNER=0x.. STOCKS=0x..,0x.. FOUNDRY_PROFILE=live base-forge script script/DeployMainnet.s.sol \
///        --rpc-url base --account deployer --sender <deployer address> --broadcast --slow
contract DeployMainnet is Script {
    function run() external {
        require(block.chainid == 8453, "Base mainnet only");
        address owner = vm.envAddress("OWNER");
        address[] memory stocks = vm.envAddress("STOCKS", ",");

        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();
        HeliosWalls walls = new HeliosWalls(deployer);
        for (uint256 i = 0; i < stocks.length; ++i) {
            require(StdPrecompiles.B20_FACTORY.isB20Initialized(stocks[i]), "not a B20 token");
            walls.setListed(stocks[i], true);
        }
        // Two-step transfer: `owner` must call acceptOwnership().
        if (owner != deployer) walls.transferOwnership(owner);
        vm.stopBroadcast();

        console2.log("HeliosWalls", address(walls));
        console2.log("deploy block", block.number);
    }
}
