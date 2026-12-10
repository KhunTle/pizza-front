import { Suspense } from 'react';
import { OrderTrackingClient } from '@/components/customer/OrderTrackingClient';

async function OrderTrackingLoader({
  params,
}: {
  params: Promise<{ orderCode: string }>;
}) {
  const { orderCode } = await params;
  return <OrderTrackingClient orderCode={orderCode} />;
}

export default function OrderTrackingPage({
  params,
}: {
  params: Promise<{ orderCode: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fffbf7] px-4 py-8">
          <div className="mx-auto max-w-xl h-64 animate-pulse rounded-3xl bg-stone-200/70" />
        </div>
      }
    >
      <OrderTrackingLoader params={params} />
    </Suspense>
  );
}
