'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Flame,
  PackageCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { fetchOrderByCode } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import {
  CRUST_LABELS,
  ORDER_STATUS_LABELS,
  type Order,
  type OrderStatus,
} from '@/types/pizza';

const STEPS_PICKUP: OrderStatus[] = [
  'PENDING',
  'PREPARING',
  'READY',
  'COMPLETED',
];
const STEPS_DELIVERY: OrderStatus[] = [
  'PENDING',
  'PREPARING',
  'DELIVERING',
  'COMPLETED',
];

function StatusIcon({ status }: { status: OrderStatus }) {
  switch (status) {
    case 'PENDING':
      return <Clock className="h-5 w-5" />;
    case 'PREPARING':
      return <Flame className="h-5 w-5" />;
    case 'READY':
      return <PackageCheck className="h-5 w-5" />;
    case 'DELIVERING':
      return <Truck className="h-5 w-5" />;
    case 'COMPLETED':
      return <CheckCircle2 className="h-5 w-5" />;
    case 'CANCELLED':
      return <XCircle className="h-5 w-5" />;
  }
}

export function OrderTrackingClient({ orderCode }: { orderCode: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderCode) return;

    fetchOrderByCode(orderCode)
      .then((data) => {
        setOrder(data);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'ไม่พบออเดอร์นี้');
      })
      .finally(() => setLoading(false));

    const socket = getSocket();
    socket.emit('join:order', { orderCode });

    const onStatusUpdated = (updated: Order) => {
      if (updated.orderCode === orderCode) {
        setOrder(updated);
      }
    };

    socket.on('order:status_updated', onStatusUpdated);
    return () => {
      socket.off('order:status_updated', onStatusUpdated);
    };
  }, [orderCode]);

  const steps =
    order?.deliveryType === 'DELIVERY' ? STEPS_DELIVERY : STEPS_PICKUP;
  const currentStepIndex = order ? steps.indexOf(order.status) : 0;

  return (
    <div className="min-h-screen bg-[#fffbf7] px-4 py-8">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-orange-600"
          >
            <ArrowLeft className="h-4 w-4" />
            กลับไปหน้าเมนูพิซซ่า
          </Link>

          <Link
            href="/my-orders"
            className="text-sm font-semibold text-orange-600 hover:underline"
          >
            ประวัติการสั่งซื้อทั้งหมด →
          </Link>
        </div>

        {loading ? (
          <div className="h-64 animate-pulse rounded-3xl bg-stone-200/70" />
        ) : error || !order ? (
          <div className="rounded-3xl border border-red-200 bg-white p-8 text-center shadow-xs">
            <p className="text-lg font-bold text-red-600">
              {error || 'ไม่พบข้อมูลออเดอร์'}
            </p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              กลับหน้าแรก
            </Link>
          </div>
        ) : (
          <div className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
            <div className="bg-gradient-to-r from-orange-600 to-amber-500 p-6 text-white">
              <p className="text-xs font-medium text-orange-100">
                ติดตามสถานะแบบเรียลไทม์
              </p>
              <h1 className="mt-1 text-2xl font-bold">{order.orderCode}</h1>
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1.5 text-sm font-bold backdrop-blur-xs">
                <StatusIcon status={order.status} />
                {ORDER_STATUS_LABELS[order.status]}
              </div>
            </div>

            <div className="p-6 space-y-6">
              {order.status === 'CANCELLED' ? (
                <div className="rounded-2xl bg-red-50 p-4 text-center text-sm font-semibold text-red-600">
                  ออเดอร์นี้ถูกยกเลิกแล้ว
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {steps.map((step, idx) => {
                    const done = idx <= currentStepIndex;
                    return (
                      <div key={step} className="text-center">
                        <div
                          className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full ${
                            done
                              ? 'bg-orange-600 text-white'
                              : 'bg-stone-100 text-stone-400'
                          }`}
                        >
                          <StatusIcon status={step} />
                        </div>
                        <p
                          className={`mt-2 text-[11px] font-semibold ${
                            done ? 'text-stone-900' : 'text-stone-400'
                          }`}
                        >
                          {ORDER_STATUS_LABELS[step]}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="rounded-2xl bg-stone-50 p-4 text-sm space-y-1.5">
                <p>
                  <span className="text-stone-500">ผู้สั่ง:</span>{' '}
                  <strong>{order.customerName}</strong> ({order.customerPhone})
                </p>
                <p>
                  <span className="text-stone-500">การรับสินค้า:</span>{' '}
                  <strong>
                    {order.deliveryType === 'PICKUP'
                      ? 'รับหน้าร้าน (จ่ายหน้าร้าน)'
                      : 'จัดส่งถึงที่ (จ่ายปลายทาง)'}
                  </strong>
                </p>
                {order.deliveryAddress && (
                  <p>
                    <span className="text-stone-500">ที่อยู่จัดส่ง:</span>{' '}
                    {order.deliveryAddress}
                  </p>
                )}
                {order.note && (
                  <p>
                    <span className="text-stone-500">หมายเหตุ:</span>{' '}
                    {order.note}
                  </p>
                )}
              </div>

              <div>
                <h2 className="mb-3 font-bold text-stone-900">รายการอาหาร</h2>
                <div className="space-y-2.5">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between border-b border-stone-100 pb-2.5 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-stone-900">
                          {item.pizzaNameSnapshot} x{item.quantity}
                        </p>
                        <p className="text-xs text-stone-500">
                          {CRUST_LABELS[item.crustType]}
                          {item.extraCheese
                            ? ` • เพิ่มชีส (+฿${item.extraCheesePriceSnapshot})`
                            : ''}
                        </p>
                        {item.itemNote && (
                          <p className="text-xs text-orange-700">
                            หมายเหตุ: {item.itemNote}
                          </p>
                        )}
                      </div>
                      <span className="font-bold text-stone-900">
                        ฿{item.subtotal}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between text-lg font-bold">
                  <span>ยอดรวมสุทธิ</span>
                  <span className="text-orange-600">฿{order.totalPrice}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
