// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {StressEVMHub} from "../src/StressEVMHub.sol";
import {IGamma, IGAMMA_ADDRESS} from "../src/interfaces/IGamma.sol";
import {IMetagraph, IMetagraph_ADDRESS} from "../src/interfaces/IMetagraph.sol";
import {IDrand, IDRAND_ADDRESS} from "../src/interfaces/IDrand.sol";

interface Vm {
    function prank(address) external;
    function deal(address, uint256) external;
    function expectRevert(bytes4) external;
    function mockCall(address, bytes calldata, bytes calldata) external;
}

contract StressEVMHubTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    StressEVMHub hub;
    uint16 constant NETUID = 673;
    bytes32 constant SERVICE_HOTKEY = bytes32(uint256(0xA11CE));
    bytes32 constant VALIDATOR_HOTKEY = bytes32(uint256(0xB0B));
    address constant BUYER = address(0x1111);
    address constant VALIDATOR_EVM = address(0x2222);

    function setUp() public {
        hub = new StressEVMHub(NETUID, SERVICE_HOTKEY, 0.01 ether, 100_000_000); // 0.1 Gamma ($0.10)
        hub.authorizePublisher(VALIDATOR_EVM, VALIDATOR_HOTKEY);

        // Mock IDrand.getStoredRoundRange() -> (34589000, 34589397)
        vm.mockCall(
            IDRAND_ADDRESS,
            abi.encodeWithSelector(IDrand.getStoredRoundRange.selector),
            abi.encode(uint64(34589000), uint64(34589397))
        );
    }

    function testSubmitAuditJobWithTaoFallback() public {
        vm.deal(BUYER, 1 ether);
        vm.prank(BUYER);
        uint256 jobId = hub.submitAuditJob{value: 0.05 ether}(
            0,
            keccak256("snapshot_lst_v1"),
            2000,
            0,
            false
        );
        assert(jobId == 1);
        (, address req, uint8 poolId, , uint16 maxShock, uint64 gammaSpent, uint256 taoWei, uint64 drandRound, bool settled) =
            hub.auditJobs(jobId);
        assert(req == BUYER);
        assert(poolId == 0);
        assert(maxShock == 2000);
        assert(gammaSpent == 0);
        assert(taoWei == 0.05 ether);
        assert(drandRound == 34589397);
        assert(!settled);
    }

    function testSubmitAuditJobWithGammaPrecompile() public {
        uint64 gammaAmount = 500_000_000; // $0.50 Gamma
        vm.mockCall(
            IGAMMA_ADDRESS,
            abi.encodeWithSelector(IGamma.spendGamma.selector, SERVICE_HOTKEY, NETUID, gammaAmount),
            ""
        );

        vm.prank(BUYER);
        uint256 jobId = hub.submitAuditJob(
            1,
            keccak256("snapshot_subtensor_alpha_vault"),
            2500,
            gammaAmount,
            true
        );
        assert(jobId == 1);
        (, , , , , uint64 gammaSpent, uint256 taoWei, , ) = hub.auditJobs(jobId);
        assert(gammaSpent == gammaAmount);
        assert(taoWei == 0);
    }

    function testPublishEpochVerdictRequiresLiveMetagraphValidator() public {
        vm.mockCall(
            IMetagraph_ADDRESS,
            abi.encodeWithSelector(IMetagraph.getValidatorStatus.selector, NETUID, uint16(1)),
            abi.encode(true)
        );
        vm.mockCall(
            IMetagraph_ADDRESS,
            abi.encodeWithSelector(IMetagraph.getHotkey.selector, NETUID, uint16(1)),
            abi.encode(VALIDATOR_HOTKEY)
        );

        StressEVMHub.RiskParams memory params = StressEVMHub.RiskParams({
            ltvBps: 7500,
            ltBps: 8200,
            liqBonusBps: 500,
            borrowCapBps: 8000,
            supplyCapBps: 9000,
            kinkBps: 8000
        });

        bytes32 fp = keccak256("cascade_lst_depeg_v1");
        vm.prank(VALIDATOR_EVM);
        hub.publishEpochVerdict(1, 0, 1, params, 0, 1800, fp);

        (StressEVMHub.RiskParams memory stored, uint64 epoch, uint64 badDebt, bytes32 storedFp) =
            hub.getLatestSafeParams(0);
        assert(stored.ltvBps == 7500);
        assert(stored.ltBps == 8200);
        assert(epoch == 1);
        assert(badDebt == 0);
        assert(storedFp == fp);
    }

    function testPublishEpochVerdictRevertsIfLtvGeLt() public {
        StressEVMHub.RiskParams memory badParams = StressEVMHub.RiskParams({
            ltvBps: 8500,
            ltBps: 8500,
            liqBonusBps: 500,
            borrowCapBps: 8000,
            supplyCapBps: 9000,
            kinkBps: 8000
        });
        vm.prank(VALIDATOR_EVM);
        vm.expectRevert(StressEVMHub.InvalidRiskParams.selector);
        hub.publishEpochVerdict(1, 0, 1, badParams, 0, 1800, bytes32(0));
    }
}
