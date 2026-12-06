export const SUBTENSOR_EVM_TESTNET = {
  id: 945,
  chainIdHex: "0x3b1",
  name: "Bittensor Finney Testnet (Subtensor EVM)",
  rpcUrl: "https://test.finney.opentensor.ai",
  symbol: "tTAO",
  precompiles: {
    metagraph: "0x0000000000000000000000000000000000000802",
    drand: "0x0000000000000000000000000000000000000810",
    gamma: "0x0000000000000000000000000000000000000814",
  },
} as const;

export const STRESS_EVM_HUB_ABI = [
  {
    type: "function",
    name: "submitAuditJob",
    stateMutability: "payable",
    inputs: [
      { name: "poolId", type: "uint8" },
      { name: "snapshotStateRoot", type: "bytes32" },
      { name: "maxShockBps", type: "uint16" },
      { name: "gammaAmount", type: "uint64" },
      { name: "useGamma", type: "bool" },
    ],
    outputs: [{ name: "jobId", type: "uint256" }],
  },
  {
    type: "function",
    name: "getLatestSafeParams",
    stateMutability: "view",
    inputs: [{ name: "poolId", type: "uint8" }],
    outputs: [
      {
        name: "safeParams",
        type: "tuple",
        components: [
          { name: "ltvBps", type: "uint16" },
          { name: "ltBps", type: "uint16" },
          { name: "liqBonusBps", type: "uint16" },
          { name: "borrowCapBps", type: "uint16" },
          { name: "supplyCapBps", type: "uint16" },
          { name: "kinkBps", type: "uint16" },
        ],
      },
      { name: "epoch", type: "uint64" },
      { name: "worstBadDebtUsdE6", type: "uint64" },
      { name: "fingerprint", type: "bytes32" },
    ],
  },
] as const;
