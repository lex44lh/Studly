import { demoMode } from "@/lib/api/catalog";
import LiveService from "@/components/catalog/LiveService";
import { LiveOrderDetail } from "@/features/live-commerce";
import { OrderDetail } from "@/features/demo-workspace/CommerceWorkspace";
import ServiceWorkspace from "@/features/demo-workspace/ServiceWorkspace";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ order?: string | string[]; dispute?: string | string[] }> };

export default async function ServicePage({ params, searchParams }: Props) {
  const [{ id }, { order, dispute }] = await Promise.all([params, searchParams]);
  if (demoMode) {
    return typeof order === "string" && order.startsWith("order-")
      ? <OrderDetail key={order} id={order} serviceId={id} />
      : <ServiceWorkspace key={id} id={id} />;
  }
  return typeof order === "string" && /^[1-9]\d*$/.test(order)
    ? <LiveOrderDetail id={order} serviceId={id} disputeOpen={dispute === "1"} />
    : <LiveService key={id} id={id} />;
}
