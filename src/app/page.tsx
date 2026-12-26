import { isAuthenticated, isPinConfigured } from "@/lib/auth";
import PinGate from "@/components/PinGate";
import OutreachWorkspace from "@/components/OutreachWorkspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isPinConfigured();
  const authenticated = configured ? await isAuthenticated() : false;

  if (!authenticated) {
    return <PinGate pinConfigured={configured} />;
  }

  return <OutreachWorkspace />;
}
