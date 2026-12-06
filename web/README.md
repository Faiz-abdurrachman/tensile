# Tensile Risk Arena Dashboard (`SN 680`)

Next.js 15 + Tailwind CSS v4 + Framer Motion + viem frontend for **Tensile** (`NetUID 680`, Bittensor Finney Testnet & Subtensor EVM Chain `945`).

## Views
1. **Overview**: Sculptural editorial hero + interactive 3-pool / 8-bucket EVM solvency simulator + Pinned EVM Arenas market table.
2. **Arenas**: Epoch-by-epoch Red-Team (`mechid=0`) attack sequence trace inspector & Blue-Team (`mechid=1`) safe Pareto frontier chart.
3. **Verifier**: On-demand local Rust REVM 43 replay (`/api/verify`) + 10-Attack Adversarial Proof Suite & anti-Sybil fingerprint evidence.
4. **Audit Hub**: Live Subtensor EVM (`Chain ID 945`) RPC health (`/api/testnet`), `IGamma (0x0814)` / TestTAO `submitAuditJob()` builder, and verified on-chain risk oracle inspector.

## Run Locally
```bash
pnpm install --ignore-workspace
pnpm dev
# Open http://localhost:3000
```
