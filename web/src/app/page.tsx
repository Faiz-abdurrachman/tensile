import RiskArenaDashboard from "@/components/RiskArenaDashboard";
import { loadEpochReceipts, loadPoolSnapshots } from "@/lib/receipts";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const receipts = loadEpochReceipts();
  const snapshots = loadPoolSnapshots();

  return <RiskArenaDashboard receipts={receipts} snapshots={snapshots} />;
}
