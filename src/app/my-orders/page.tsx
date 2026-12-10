'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  History,
  MapPin,
  PackageCheck,
  ReceiptText,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import { ApiError, fetchMyOrders } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import {
  CRUST_LABELS,
  ORDER_STATUS_LABELS,
  type Order,
  type OrderStatus,
} from '@/types/pizza';

const ACTIVE_STATUSES = new Set<OrderStatus>([
  'PENDING',
  'PREPARING',
  'READY',
  'DELIVERING',
]);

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

const STATUS_BADGE_CLASSES: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  PREPARING: 'bg-orange-100 text-orange-800 border-orange-200',
  READY: 'bg-sky-100 text-sky-800 border-sky-200',
  DELIVERING: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  COMPLETED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-red-50 text-red-600 border-red-200',
};

function StatusIcon({
  status,
  className = 'h-4 w-4',
}: {
  status: OrderStatus;
  className?: string;
}) {
  switch (status) {
    case 'PENDING':
      return <Clock className={className} />;
    case 'PREPARING':
      return <Flame className={className} />;
    case 'READY':
      return <PackageCheck className={className} />;
    case 'DELIVERING':
      return <Truck className={className} />;
    case 'COMPLETED':
      return <CheckCircle2 className={className} />;
    case 'CANCELLED':
      return <XCircle className={className} />;
  }
}

function formatThaiDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('th-TH', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function MyOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'active' | 'history' | 'all'>('active');

  useEffect(() => {
    let active = true;

    fetchMyOrders()
      .then((data) => {
        if (!active) return;
        setOrders(data);
        setError(null);
        const hasActive = data.some((o) => ACTIVE_STATUSES.has(o.status));
        if (!hasActive && data.length > 0) {
          setTab('history');
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace('/login?redirect=/my-orders');
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถโหลดประวัติการสั่งซื้อได้',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  // Subscribe to real-time status updates for all customer orders
  const orderCodesKey = useMemo(
    () => orders.map((o) => o.orderCode).join(','),
    [orders],
  );

  useEffect(() => {
    if (!orderCodesKey) return;
    const codes = orderCodesKey.split(',');
    const socket = getSocket();

    for (const orderCode of codes) {
      socket.emit('join:order', { orderCode });
    }

    const onStatusUpdated = (updated: Order) => {
      setOrders((prev) =>
        prev.map((o) => (o.orderCode === updated.orderCode ? updated : o)),
      );
    };

    socket.on('order:status_updated', onStatusUpdated);
    return () => {
      socket.off('order:status_updated', onStatusUpdated);
    };
  }, [orderCodesKey]);

  const activeOrders = useMemo(
    () => orders.filter((o) => ACTIVE_STATUSES.has(o.status)),
    [orders],
  );

  const historyOrders = useMemo(
    () => orders.filter((o) => !ACTIVE_STATUSES.has(o.status)),
    [orders],
  );

  const displayedOrders =
    tab === 'active'
      ? activeOrders
      : tab === 'history'
        ? historyOrders
        : orders;

  return (
    <div className="min-h-screen bg-[#fffbf7] pb-16">
      <header className="sticky top-0 z-30 border-b border-orange-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 hover:border-orange-300 hover:text-orange-600"
              aria-label="กลับหน้าเมนู"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold text-stone-900 sm:text-lg">
                ออเดอร์ของฉัน &amp; ประวัติการสั่งซื้อ
              </h1>
              <p className="text-xs text-stone-500">
                อัปเดตสถานะอัตโนมัติแบบเรียลไทม์
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
          >
            สั่งพิซซ่าเพิ่ม
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        {/* Tabs */}
        <div className="mb-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
              tab === 'active'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
            }`}
          >
            <Flame className="h-4 w-4" />
            กำลังดำเนินการ ({activeOrders.length})
          </button>

          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
              tab === 'history'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
            }`}
          >
            <History className="h-4 w-4" />
            ประวัติการสั่งซื้อ ({historyOrders.length})
          </button>

          <button
            type="button"
            onClick={() => setTab('all')}
            className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
              tab === 'all'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
            }`}
          >
            <ReceiptText className="h-4 w-4" />
            ทั้งหมด ({orders.length})
          </button>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-48 animate-pulse rounded-3xl bg-stone-200/70"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            {error}
          </div>
        ) : displayedOrders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
            <p className="text-4xl">🍕</p>
            <p className="mt-3 font-bold text-stone-800">
              {tab === 'active'
                ? 'ยังไม่มีออเดอร์ที่กำลังดำเนินการ'
                : tab === 'history'
                  ? 'ยังไม่มีประวัติการสั่งซื้อที่เสร็จสิ้น'
                  : 'คุณยังไม่เคยสั่งพิซซ่าเลย'}
            </p>
            <p className="mt-1 text-sm text-stone-500">
              เลือกหน้าพิซซ่าอบร้อนที่ชอบได้เลยครับ
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex items-center rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-orange-700"
            >
              ไปดูเมนูพิซซ่า
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {displayedOrders.map((order) => {
              const isActive = ACTIVE_STATUSES.has(order.status);
              const steps =
                order.deliveryType === 'DELIVERY'
                  ? STEPS_DELIVERY
                  : STEPS_PICKUP;
              const currentStepIndex = steps.indexOf(order.status);

              return (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xs transition hover:shadow-md"
                >
                  {/* Card Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-stone-50/70 px-5 py-3.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-stone-900">
                          {order.orderCode}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-stone-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                          {order.deliveryType === 'DELIVERY' ? (
                            <>
                              <Truck className="h-3 w-3" /> จัดส่ง
                            </>
                          ) : (
                            <>
                              <Store className="h-3 w-3" /> รับหน้าร้าน
                            </>
                          )}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">
                        สั่งเมื่อ {formatThaiDateTime(order.createdAt)}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${STATUS_BADGE_CLASSES[order.status]}`}
                    >
                      <StatusIcon status={order.status} className="h-3.5 w-3.5" />
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                  </div>

                  <div className="space-y-4 p-5">
                    {/* Live 4-step progress for active orders */}
                    {isActive && (
                      <div className="rounded-2xl bg-orange-50/60 p-3.5">
                        <div className="grid grid-cols-4 gap-2">
                          {steps.map((step, idx) => {
                            const done = idx <= currentStepIndex;
                            const isCurrent = idx === currentStepIndex;
                            return (
                              <div key={step} className="text-center">
                                <div
                                  className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full transition ${
                                    isCurrent
                                      ? 'bg-orange-600 text-white ring-4 ring-orange-200'
                                      : done
                                        ? 'bg-orange-500 text-white'
                                        : 'bg-stone-200 text-stone-400'
                                  }`}
                                >
                                  <StatusIcon
                                    status={step}
                                    className="h-4 w-4"
                                  />
                                </div>
                                <p
                                  className={`mt-1.5 text-[11px] font-semibold leading-tight ${
                                    done ? 'text-stone-800' : 'text-stone-400'
                                  }`}
                                >
                                  {ORDER_STATUS_LABELS[step]}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Order Items */}
                    <div className="space-y-2">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 text-sm"
                        >
                          <div>
                            <p className="font-semibold text-stone-900">
                              {item.pizzaNameSnapshot}{' '}
                              <span className="text-stone-500">
                                × {item.quantity}
                              </span>
                            </p>
                            <p className="text-xs text-stone-500">
                              {CRUST_LABELS[item.crustType]}
                              {item.extraCheese
                                ? ` • เพิ่มชีส (+฿${item.extraCheesePriceSnapshot})`
                                : ''}
                              {item.itemNote ? ` • ${item.itemNote}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 font-semibold text-stone-800">
                            ฿{item.subtotal}
                          </span>
                        </div>
                      ))}
                    </div>

                    {order.deliveryType === 'DELIVERY' &&
                      order.deliveryAddress && (
                        <div className="flex items-start gap-1.5 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                          <span>{order.deliveryAddress}</span>
                        </div>
                      )}

                    {/* Card Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
                      <div>
                        <span className="text-xs text-stone-500">
                          ยอดรวมทั้งหมด
                        </span>
                        <p className="text-lg font-bold text-orange-600">
                          ฿{order.totalPrice}
                        </p>
                      </div>

                      <Link
                        href={`/orders/${encodeURIComponent(order.orderCode)}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2 text-xs font-bold text-orange-700 hover:bg-orange-100"
                      >
                        ติดตามสถานะแบบเต็ม
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
