// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IGamma, IGAMMA_ADDRESS} from "./interfaces/IGamma.sol";
import {IMetagraph, IMetagraph_ADDRESS} from "./interfaces/IMetagraph.sol";
import {IDrand, IDRAND_ADDRESS} from "./interfaces/IDrand.sol";

/// @title StressEVMHub
/// @notice Subtensor EVM (Chain ID 945 Testnet / 964 Mainnet) entry point for StressEVM:
///         1. Organic buyer DeFi risk-audit job queue funded via native GammaPrecompile (0x0814, burning Alpha)
///            or TAO escrow fallback on testnet.
///         2. On-chain Verified Risk Oracle storing winning Blue-Team safe parameters and Red-Team
///            cascade fingerprints, gated by live MetagraphPrecompile (0x0802) validator status and
///            anchored to DrandPrecompile (0x0810) randomness rounds.
contract StressEVMHub {
    struct RiskParams {
        uint16 ltvBps;          // Max Loan-to-Value (1000..9500)
        uint16 ltBps;           // Liquidation Threshold (ltBps > ltvBps)
        uint16 liqBonusBps;     // Liquidation Bonus (100..2000)
        uint16 borrowCapBps;    // Borrow Cap % of baseline capacity
        uint16 supplyCapBps;    // Supply Cap % of baseline collateral
        uint16 kinkBps;         // Interest rate kink utilization
    }

    struct AuditJob {
        uint256 jobId;
        address requester;
        uint8 poolId;
        bytes32 snapshotStateRoot;
        uint16 maxShockBps;
        uint64 gammaSpent;      // gamma units (1e9 = $1 USD) if paid via GammaPrecompile
        uint256 taoEscrowedWei; // wei if paid via TestTAO fallback
        uint64 submittedAtDrandRound;
        bool settled;
    }

    struct EpochVerdict {
        uint64 epoch;
        uint8 poolId;
        uint16 validatorUid;
        bytes32 validatorHotkey;
        RiskParams safeParams;
        uint64 worstBadDebtUsdE6;
        uint16 minShockBps;
        bytes32 rootCauseFingerprint;
        uint64 drandLatestRound;
        uint64 publishedAtBlock;
    }

    address public immutable owner;
    uint16 public netuid;
    bytes32 public serviceHotkey;
    uint256 public minTaoFeeWei;
    uint64 public minGammaFee; // 1e9 = $1.00 USD (0.1 Gamma minimum per IGamma spec)

    uint256 public nextJobId = 1;
    mapping(uint256 => AuditJob) public auditJobs;
    mapping(uint8 => EpochVerdict) public latestVerdictByPool;
    mapping(uint64 => mapping(uint8 => EpochVerdict)) public verdictByEpochAndPool;
    mapping(address => bytes32) public authorizedPublisherHotkey;

    event AuditJobSubmitted(
        uint256 indexed jobId,
        address indexed requester,
        uint8 indexed poolId,
        bytes32 snapshotStateRoot,
        uint16 maxShockBps,
        uint64 gammaSpent,
        uint256 taoEscrowedWei,
        uint64 drandRound
    );

    event EpochVerdictPublished(
        uint64 indexed epoch,
        uint8 indexed poolId,
        uint16 validatorUid,
        bytes32 validatorHotkey,
        uint16 ltvBps,
        uint16 ltBps,
        uint64 worstBadDebtUsdE6,
        bytes32 rootCauseFingerprint,
        uint64 drandRound
    );

    event SubnetConfigured(uint16 indexed netuid, bytes32 serviceHotkey);
    event PublisherAuthorized(address indexed evmPublisher, bytes32 hotkey);

    error OnlyOwner();
    error InvalidRiskParams();
    error InvalidShockRange();
    error InsufficientFee();
    error UnauthorizedValidator();
    error InvalidPoolRoot();

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    constructor(
        uint16 _netuid,
        bytes32 _serviceHotkey,
        uint256 _minTaoFeeWei,
        uint64 _minGammaFee
    ) {
        owner = msg.sender;
        netuid = _netuid;
        serviceHotkey = _serviceHotkey;
        minTaoFeeWei = _minTaoFeeWei;
        minGammaFee = _minGammaFee;
    }

    function setSubnetConfig(uint16 _netuid, bytes32 _serviceHotkey) external onlyOwner {
        netuid = _netuid;
        serviceHotkey = _serviceHotkey;
        emit SubnetConfigured(_netuid, _serviceHotkey);
    }

    /// @notice Map an EVM publisher address to its registered Bittensor validator hotkey.
    function authorizePublisher(address evmPublisher, bytes32 hotkey) external onlyOwner {
        authorizedPublisherHotkey[evmPublisher] = hotkey;
        emit PublisherAuthorized(evmPublisher, hotkey);
    }

    /// @notice Submit a custom DeFi pool stress-audit job.
    /// @dev Supports native GammaPrecompile (0x0814) credit spending (burning subnet Alpha) or TAO escrow fallback.
    function submitAuditJob(
        uint8 poolId,
        bytes32 snapshotStateRoot,
        uint16 maxShockBps,
        uint64 gammaAmount,
        bool useGamma
    ) external payable returns (uint256 jobId) {
        if (snapshotStateRoot == bytes32(0)) revert InvalidPoolRoot();
        if (maxShockBps < 500 || maxShockBps > 3500) revert InvalidShockRange();

        uint64 paidGamma = 0;
        uint256 paidTaoWei = 0;

        if (useGamma) {
            if (gammaAmount < minGammaFee) revert InsufficientFee();
            // Spends caller's Gamma deposit (1e9 = $1 USD) toward StressEVM's service hotkey on `netuid`
            IGamma(IGAMMA_ADDRESS).spendGamma(serviceHotkey, netuid, gammaAmount);
            paidGamma = gammaAmount;
        } else {
            if (msg.value < minTaoFeeWei) revert InsufficientFee();
            paidTaoWei = msg.value;
        }

        (, uint64 latestRound) = IDrand(IDRAND_ADDRESS).getStoredRoundRange();

        jobId = nextJobId++;
        auditJobs[jobId] = AuditJob({
            jobId: jobId,
            requester: msg.sender,
            poolId: poolId,
            snapshotStateRoot: snapshotStateRoot,
            maxShockBps: maxShockBps,
            gammaSpent: paidGamma,
            taoEscrowedWei: paidTaoWei,
            submittedAtDrandRound: latestRound,
            settled: false
        });

        emit AuditJobSubmitted(
            jobId,
            msg.sender,
            poolId,
            snapshotStateRoot,
            maxShockBps,
            paidGamma,
            paidTaoWei,
            latestRound
        );
    }

    /// @notice Publish an epoch's deterministically verified Blue-Team safe params and worst Red-Team cascade.
    /// @dev Enforces live Subtensor validator permit & hotkey binding via MetagraphPrecompile (0x0802).
    function publishEpochVerdict(
        uint64 epoch,
        uint8 poolId,
        uint16 validatorUid,
        RiskParams calldata safeParams,
        uint64 worstBadDebtUsdE6,
        uint16 minShockBps,
        bytes32 rootCauseFingerprint
    ) external {
        _validateRiskParams(safeParams);

        bytes32 expectedHotkey = authorizedPublisherHotkey[msg.sender];
        if (expectedHotkey == bytes32(0)) revert UnauthorizedValidator();

        IMetagraph meta = IMetagraph(IMetagraph_ADDRESS);
        if (!meta.getValidatorStatus(netuid, validatorUid)) revert UnauthorizedValidator();
        if (meta.getHotkey(netuid, validatorUid) != expectedHotkey) revert UnauthorizedValidator();

        (, uint64 latestRound) = IDrand(IDRAND_ADDRESS).getStoredRoundRange();

        EpochVerdict memory verdict = EpochVerdict({
            epoch: epoch,
            poolId: poolId,
            validatorUid: validatorUid,
            validatorHotkey: expectedHotkey,
            safeParams: safeParams,
            worstBadDebtUsdE6: worstBadDebtUsdE6,
            minShockBps: minShockBps,
            rootCauseFingerprint: rootCauseFingerprint,
            drandLatestRound: latestRound,
            publishedAtBlock: uint64(block.number)
        });

        latestVerdictByPool[poolId] = verdict;
        verdictByEpochAndPool[epoch][poolId] = verdict;

        emit EpochVerdictPublished(
            epoch,
            poolId,
            validatorUid,
            expectedHotkey,
            safeParams.ltvBps,
            safeParams.ltBps,
            worstBadDebtUsdE6,
            rootCauseFingerprint,
            latestRound
        );
    }

    /// @notice Consumer read entry point for DeFi protocols & Risk Guardians.
    function getLatestSafeParams(uint8 poolId)
        external
        view
        returns (RiskParams memory safeParams, uint64 epoch, uint64 worstBadDebtUsdE6, bytes32 fingerprint)
    {
        EpochVerdict storage v = latestVerdictByPool[poolId];
        return (v.safeParams, v.epoch, v.worstBadDebtUsdE6, v.rootCauseFingerprint);
    }

    function _validateRiskParams(RiskParams calldata p) internal pure {
        if (p.ltvBps < 1000 || p.ltvBps > 9500) revert InvalidRiskParams();
        if (p.ltBps <= p.ltvBps || p.ltBps > 9800) revert InvalidRiskParams();
        if (p.liqBonusBps < 100 || p.liqBonusBps > 2000) revert InvalidRiskParams();
        if (p.borrowCapBps < 500 || p.borrowCapBps > 10000) revert InvalidRiskParams();
        if (p.supplyCapBps < 500 || p.supplyCapBps > 10000) revert InvalidRiskParams();
        if (p.kinkBps < 4000 || p.kinkBps > 9500) revert InvalidRiskParams();
    }
}
