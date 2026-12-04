// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {IB20} from "base-std/interfaces/IB20.sol";
import {IB20Factory} from "base-std/interfaces/IB20Factory.sol";
import {IActivationRegistry} from "base-std/interfaces/IActivationRegistry.sol";
import {B20FactoryLib} from "base-std/lib/B20FactoryLib.sol";
import {B20Constants} from "base-std/lib/B20Constants.sol";
import {StdPrecompiles} from "base-std/StdPrecompiles.sol";

import {HeliosWalls} from "../src/HeliosWalls.sol";
import {HeliosFaucet} from "../src/testnet/HeliosFaucet.sol";

/// @notice Base Sepolia (or local `anvil --base`) deployment: walls, faucet and nine B20 test stocks.
/// @dev Needs base-forge so the B20 precompiles exist during simulation:
///      FOUNDRY_PROFILE=live base-forge script script/DeployTestnet.s.sol --rpc-url base_sepolia \
///        --account deployer --sender <deployer address> --broadcast --slow
contract DeployTestnet is Script {
    uint256 private constant BASE_SEPOLIA = 84532;
    uint256 private constant LOCAL = 31337;
    uint256 private constant DRIP = 100e8;
    bytes32 private constant B20_ASSET_FEATURE = keccak256("base.b20_asset");

    function run() external {
        require(block.chainid == BASE_SEPOLIA || block.chainid == LOCAL, "testnet only");
        require(
            IActivationRegistry(StdPrecompiles.ACTIVATION_REGISTRY_ADDRESS).isActivated(B20_ASSET_FEATURE),
            "B20 asset tokens are not active on this chain"
        );

        string[9] memory tickers = ["tNVDA", "tTSLA", "tAAPL", "tGOOGL", "tAMZN", "tMETA", "tMSFT", "tNFLX", "tANT"];
        string[9] memory names = [
            "Helios Test NVDA",
            "Helios Test TSLA",
            "Helios Test AAPL",
            "Helios Test GOOGL",
            "Helios Test AMZN",
            "Helios Test META",
            "Helios Test MSFT",
            "Helios Test NFLX",
            "Helios Test ANT"
        ];
        bytes32 saltBase = vm.envOr("TOKEN_SALT", bytes32("helios-v1"));

        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();
        HeliosWalls walls = new HeliosWalls(deployer);
        HeliosFaucet faucet = new HeliosFaucet(deployer);

        address[] memory stocks = new address[](tickers.length);
        for (uint256 i = 0; i < tickers.length; ++i) {
            bytes[] memory init = new bytes[](1);
            init[0] = B20FactoryLib.encodeGrantRole(B20Constants.MINT_ROLE, address(faucet));
            stocks[i] = StdPrecompiles.B20_FACTORY
                .createB20(
                    IB20Factory.B20Variant.ASSET,
                    keccak256(abi.encode(saltBase, tickers[i])),
                    B20FactoryLib.encodeAssetCreateParams(names[i], tickers[i], deployer, 8),
                    init
                );
            walls.setListed(stocks[i], true);
            faucet.setDrip(stocks[i], DRIP);
        }
        vm.stopBroadcast();

        string memory root = "deployment";
        vm.serializeUint(root, "chainId", block.chainid);
        vm.serializeUint(root, "deployBlock", block.number);
        vm.serializeAddress(root, "walls", address(walls));
        vm.serializeAddress(root, "faucet", address(faucet));
        string memory json = vm.serializeAddress(root, "stocks", stocks);
        vm.writeJson(json, string.concat("deployments/", vm.toString(block.chainid), ".json"));

        console2.log("HeliosWalls ", address(walls));
        console2.log("HeliosFaucet", address(faucet));
        for (uint256 i = 0; i < stocks.length; ++i) {
            console2.log(tickers[i], stocks[i]);
        }
    }
}
