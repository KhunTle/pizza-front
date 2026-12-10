'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  ExternalLink,
  LogOut,
  Pencil,
  Plus,
  Power,
  Trash2,
  UtensilsCrossed,
  Volume2,
} from 'lucide-react';
import {
  adminLogin,
  adminLogout,
  checkAdminMe,
  deletePizza,
  fetchAdminOrders,
  fetchPizzas,
  fetchShopStatus,
  resolveImageUrl,
  togglePizzaAvailability,
  updateOrderStatus,
  updateShopStatus,
} from '@/lib/api';
import { reconnectSocket } from '@/lib/socket';
import { playOrderAlertSound, unlockOrderAlertAudio } from '@/lib/sound';
import {
  type AdminOrdersResponse,
  CRUST_LABELS,
  ORDER_STATUS_LABELS,
  type Order,
  type OrderStatus,
  type Pizza,
  type ShopSetting,
} from '@/types/pizza';
import { MenuFormModal } from './MenuFormModal';

const STATUS_BADGE_CLASSES: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  PREPARING: 'bg-orange-100 text-orange-800 border-orange-200',
  READY: 'bg-sky-100 text-sky-800 border-sky-200',
  DELIVERING: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  COMPLETED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-stone-100 text-stone-500 border-stone-200',
};

export function AdminDashboard() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<'orders' | 'menu'>('orders');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [newOrderToast, setNewOrderToast] = useState<string | null>(null);
  const soundEnabledRef = useRef(true);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedInitialOrdersRef = useRef(false);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const [ordersData, setOrdersData] = useState<AdminOrdersResponse>({
    summary: { todayOrders: 0, todayRevenue: 0, pendingCount: 0 },
    orders: [],
  });
  const [pizzas, setPizzas] = useState<Pizza[]>([]);
  const [shop, setShop] = useState<ShopSetting>({
    id: 1,
    isShopOpen: true,
    closedMessage: null,
    extraCheesePrice: 20,
    defaultPizzaPrice: 180,
  });

  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingPizza, setEditingPizza] = useState<Pizza | null>(null);

  const triggerNewOrderAlert = useCallback((order: Order) => {
    if (knownOrderIdsRef.current.has(order.id)) return;
    knownOrderIdsRef.current.add(order.id);

    if (soundEnabledRef.current) {
      playOrderAlertSound();
    }
    setNewOrderToast(
      `มีออเดอร์ใหม่! ${order.orderCode} (${order.customerName}) • ฿${order.totalPrice}`,
    );
    window.setTimeout(() => setNewOrderToast(null), 7000);
  }, []);

  const syncOrders = useCallback(
    async (notifyNew: boolean) => {
      const oData = await fetchAdminOrders();
      if (notifyNew && hasLoadedInitialOrdersRef.current) {
        const freshPending = oData.orders.find(
          (o) => !knownOrderIdsRef.current.has(o.id) && o.status === 'PENDING',
        );
        for (const o of oData.orders) {
          if (o.id !== freshPending?.id) {
            knownOrderIdsRef.current.add(o.id);
          }
        }
        if (freshPending) {
          triggerNewOrderAlert(freshPending);
        }
      } else {
        for (const o of oData.orders) {
          knownOrderIdsRef.current.add(o.id);
        }
        hasLoadedInitialOrdersRef.current = true;
      }
      setOrdersData(oData);
    },
    [triggerNewOrderAlert],
  );

  const loadAllAdminData = useCallback(async () => {
    const [, pData, sData] = await Promise.all([
      syncOrders(false),
      fetchPizzas(),
      fetchShopStatus(),
    ]);
    setPizzas(pData);
    setShop(sData);
  }, [syncOrders]);

  useEffect(() => {
    checkAdminMe()
      .then((res) => {
        setAuthenticated(res.authenticated);
      })
      .catch(() => {
        setAuthenticated(false);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!authenticated) return;

    void loadAllAdminData();

    // Unlock mobile audio on first touch/click anywhere in admin page
    const handleUserGesture = () => unlockOrderAlertAudio();
    window.addEventListener('pointerdown', handleUserGesture, { once: true });

    // Reconnect socket so handshake sends the latest pizza_admin_session cookie
    const socket = reconnectSocket();

    const joinAdminRoom = () => {
      socket.emit(
        'join:admin',
        {},
        (ack?: { joined?: boolean; error?: string }) => {
          setRealtimeConnected(Boolean(ack?.joined));
        },
      );
    };

    const onConnect = () => {
      joinAdminRoom();
      void syncOrders(true).catch(() => {});
    };

    const onDisconnect = () => {
      setRealtimeConnected(false);
    };

    const onOrderCreated = (order: Order) => {
      triggerNewOrderAlert(order);
      void syncOrders(false).catch(() => {});
    };

    const onOrderStatusUpdated = () => {
      void syncOrders(false).catch(() => {});
    };

    const onMenuUpdated = () => {
      void fetchPizzas().then(setPizzas).catch(() => {});
    };

    const onShopUpdated = (updated: ShopSetting) => {
      setShop(updated);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('order:created', onOrderCreated);
    socket.on('order:status_updated', onOrderStatusUpdated);
    socket.on('menu:updated', onMenuUpdated);
    socket.on('shop:status_updated', onShopUpdated);

    if (socket.connected) {
      joinAdminRoom();
    }

    // Safety-net polling every 10s + on tab wake-up (handles mobile sleep/reconnect)
    const pollInterval = window.setInterval(() => {
      void syncOrders(true).catch(() => {});
    }, 10000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (!socket.connected) {
          socket.connect();
        } else {
          joinAdminRoom();
        }
        void syncOrders(true).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('pointerdown', handleUserGesture);
      window.clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('order:created', onOrderCreated);
      socket.off('order:status_updated', onOrderStatusUpdated);
      socket.off('menu:updated', onMenuUpdated);
      socket.off('shop:status_updated', onShopUpdated);
    };
  }, [authenticated, loadAllAdminData, syncOrders, triggerNewOrderAlert]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockOrderAlertAudio();
    setLoginError(null);
    setLoggingIn(true);
    try {
      await adminLogin(username.trim(), password);
      setAuthenticated(true);
      setUsername('');
      setPassword('');
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ',
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    setAuthenticated(false);
  };

  const handleToggleShop = async () => {
    const updated = await updateShopStatus(!shop.isShopOpen);
    setShop(updated);
  };

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    await updateOrderStatus(orderId, status);
    const refreshed = await fetchAdminOrders();
    setOrdersData(refreshed);
  };

  const handleToggleAvailability = async (pizza: Pizza) => {
    await togglePizzaAvailability(pizza.id, !pizza.isAvailable);
    const refreshed = await fetchPizzas();
    setPizzas(refreshed);
  };

  const handleDeletePizza = async (pizza: Pizza) => {
    if (!window.confirm(`ต้องการลบเมนู "${pizza.name}" ใช่ไหม?`)) return;
    await deletePizza(pizza.id);
    const refreshed = await fetchPizzas();
    setPizzas(refreshed);
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center text-stone-500">
        กำลังตรวจสอบสิทธิ์...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fffbf7] px-4">
        <div className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-7 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.jpg"
            alt="Pizza Khaoyai"
            className="mx-auto h-20 w-20 rounded-full object-cover shadow-sm ring-2 ring-orange-100"
          />
          <h1 className="mt-4 text-center text-xl font-bold text-stone-900">
            เข้าสู่ระบบเจ้าของร้าน
          </h1>
          <p className="mt-1 text-center text-xs text-stone-500">
            กรอกชื่อผู้ใช้และรหัสผ่านแอดมินเพื่อจัดการออเดอร์และเมนู
          </p>

          <form onSubmit={handleLogin} className="mt-5 space-y-3">
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ชื่อผู้ใช้ (Username)"
              className="w-full rounded-xl border border-stone-200 px-4 py-3 text-sm outline-none focus:border-orange-500"
            />
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="รหัสผ่าน"
              className="w-full rounded-xl border border-stone-200 px-4 py-3 text-sm outline-none focus:border-orange-500"
            />
            {loginError && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                {loginError}
              </p>
            )}
            <button
              type="submit"
              disabled={loggingIn}
              className="w-full rounded-xl bg-orange-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-orange-700 disabled:bg-stone-300 cursor-pointer"
            >
              {loggingIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
            </button>
          </form>

          <Link
            href="/"
            className="mt-4 block text-center text-xs font-medium text-stone-500 hover:text-orange-600"
          >
            ← กลับไปหน้าร้านลูกค้า
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-20 lg:pb-10">
      {/* Real-time New Order Toast */}
      {newOrderToast && (
        <div className="fixed right-4 top-4 z-50 max-w-sm animate-bounce rounded-2xl bg-orange-600 px-5 py-3.5 text-sm font-bold text-white shadow-xl">
          🔔 {newOrderToast}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="Pizza Khaoyai"
              className="h-10 w-10 rounded-full object-cover shadow-sm ring-1 ring-orange-200"
            />
            <div>
              <h1 className="text-base font-bold text-stone-900">
                หลังบ้าน Pizza khaoyai
              </h1>
              <p className="flex items-center gap-1.5 text-xs text-stone-500">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    realtimeConnected
                      ? 'bg-emerald-500'
                      : 'animate-pulse bg-amber-400'
                  }`}
                />
                {realtimeConnected
                  ? 'เชื่อมต่อสด • แจ้งเตือนอัตโนมัติ'
                  : 'กำลังเชื่อมต่อ Real-time...'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleShop}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                shop.isShopOpen
                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                  : 'bg-red-100 text-red-700 hover:bg-red-200'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {shop.isShopOpen ? 'ร้านเปิดอยู่' : 'ปิดร้านชั่วคราว'}
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
              title="เปิด/ปิดเสียงแจ้งเตือน"
            >
              {soundEnabled ? (
                <Bell className="h-3.5 w-3.5 text-orange-600" />
              ) : (
                <BellOff className="h-3.5 w-3.5 text-stone-400" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? 'เสียงเตือน: เปิด' : 'เสียงเตือน: ปิด'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                unlockOrderAlertAudio();
                playOrderAlertSound();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100 cursor-pointer"
              title="ทดสอบเสียงแจ้งเตือน"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ทดสอบเสียง</span>
            </button>

            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ดูหน้าร้าน</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ออก</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 space-y-5">
        {/* Daily Summary Cards */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-medium text-amber-800">รอรับออเดอร์</p>
            <p className="mt-1 text-2xl sm:text-3xl font-bold text-amber-900">
              {ordersData.summary.pendingCount}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4">
            <p className="text-xs font-medium text-stone-500">ออเดอร์วันนี้</p>
            <p className="mt-1 text-2xl sm:text-3xl font-bold text-stone-900">
              {ordersData.summary.todayOrders}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-medium text-emerald-800">ยอดขายวันนี้</p>
            <p className="mt-1 text-2xl sm:text-3xl font-bold text-emerald-900">
              ฿{ordersData.summary.todayRevenue}
            </p>
          </div>
        </div>

        {/* Desktop & Tablet Tabs */}
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl border border-stone-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-orange-600 text-white'
                  : 'text-stone-600 hover:bg-stone-50'
              }`}
            >
              ออเดอร์เข้า ({ordersData.orders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer ${
                activeTab === 'menu'
                  ? 'bg-orange-600 text-white'
                  : 'text-stone-600 hover:bg-stone-50'
              }`}
            >
              จัดการเมนู ({pizzas.length})
            </button>
          </div>

          {activeTab === 'menu' && (
            <button
              type="button"
              onClick={() => {
                setEditingPizza(null);
                setMenuModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-orange-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              เพิ่มเมนูใหม่
            </button>
          )}
        </div>

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ordersData.orders.length === 0 ? (
              <div className="col-span-full rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center text-stone-400">
                ยังไม่มีออเดอร์เข้ามาในตอนนี้
              </div>
            ) : (
              ordersData.orders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-col justify-between rounded-3xl border border-stone-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-stone-900">
                          {order.orderCode}
                        </p>
                        <p className="text-xs text-stone-400">
                          {new Date(order.createdAt).toLocaleString('th-TH')}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-bold ${STATUS_BADGE_CLASSES[order.status]}`}
                      >
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </div>

                    <div className="mt-3 rounded-2xl bg-stone-50 p-3 text-xs space-y-1">
                      <p>
                        <strong>{order.customerName}</strong> •{' '}
                        <a
                          href={`tel:${order.customerPhone}`}
                          className="text-orange-600 underline"
                        >
                          {order.customerPhone}
                        </a>
                      </p>
                      <p className="font-semibold text-stone-700">
                        {order.deliveryType === 'PICKUP'
                          ? '🏪 รับหน้าร้าน'
                          : '🛵 จัดส่งถึงที่'}
                      </p>
                      {order.deliveryAddress && (
                        <p className="text-stone-600">
                          ที่อยู่: {order.deliveryAddress}
                        </p>
                      )}
                      {order.note && (
                        <p className="text-orange-700">หมายเหตุ: {order.note}</p>
                      )}
                    </div>

                    <div className="mt-3 space-y-2">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between text-sm"
                        >
                          <div>
                            <span className="font-semibold text-stone-900">
                              {item.pizzaNameSnapshot} x{item.quantity}
                            </span>
                            <p className="text-xs text-stone-500">
                              {CRUST_LABELS[item.crustType]}
                              {item.extraCheese ? ' • 🧀 เพิ่มชีส' : ''}
                              {item.itemNote ? ` (${item.itemNote})` : ''}
                            </p>
                          </div>
                          <span className="font-semibold text-stone-800">
                            ฿{item.subtotal}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 border-t border-stone-100 pt-3">
                    <div className="mb-3 flex items-center justify-between font-bold">
                      <span className="text-sm text-stone-600">ยอดรวม</span>
                      <span className="text-lg text-orange-600">
                        ฿{order.totalPrice}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {order.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusChange(order.id, 'PREPARING')
                          }
                          className="flex-1 rounded-xl bg-orange-600 py-2 text-xs font-bold text-white hover:bg-orange-700 cursor-pointer"
                        >
                          รับออเดอร์ / กำลังอบ
                        </button>
                      )}
                      {order.status === 'PREPARING' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusChange(
                              order.id,
                              order.deliveryType === 'DELIVERY'
                                ? 'DELIVERING'
                                : 'READY',
                            )
                          }
                          className="flex-1 rounded-xl bg-sky-600 py-2 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
                        >
                          {order.deliveryType === 'DELIVERY'
                            ? 'ออกไปส่งแล้ว'
                            : 'พร้อมรับที่ร้าน'}
                        </button>
                      )}
                      {(order.status === 'READY' ||
                        order.status === 'DELIVERING') && (
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusChange(order.id, 'COMPLETED')
                          }
                          className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          เสร็จสิ้น / รับเงินแล้ว
                        </button>
                      )}
                      {order.status !== 'COMPLETED' &&
                        order.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleStatusChange(order.id, 'CANCELLED')
                            }
                            className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* MENU MANAGEMENT TAB */}
        {activeTab === 'menu' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pizzas.length === 0 ? (
              <div className="col-span-full rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center text-stone-400">
                <UtensilsCrossed className="mx-auto h-10 w-10 text-stone-300" />
                <p className="mt-2 font-semibold">ยังไม่มีเมนูในร้าน</p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPizza(null);
                    setMenuModalOpen(true);
                  }}
                  className="mt-3 rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white cursor-pointer"
                >
                  + เพิ่มเมนูแรกเลย
                </button>
              </div>
            ) : (
              pizzas.map((pizza) => {
                const imgSrc = resolveImageUrl(pizza.imageUrl);
                return (
                  <div
                    key={pizza.id}
                    className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xs"
                  >
                    <div className="relative h-40 w-full bg-orange-50">
                      {imgSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgSrc}
                          alt={pizza.name}
                          className={`h-full w-full object-cover ${
                            !pizza.isAvailable ? 'grayscale opacity-60' : ''
                          }`}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-5xl">
                          🍕
                        </div>
                      )}
                      <span
                        className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-bold ${
                          pizza.isAvailable
                            ? 'bg-emerald-600 text-white'
                            : 'bg-stone-800 text-white'
                        }`}
                      >
                        {pizza.isAvailable ? 'เปิดขาย' : 'ปิดชั่วคราว'}
                      </span>
                    </div>

                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-stone-900">
                          {pizza.name}
                        </h3>
                        <span className="font-bold text-orange-600">
                          ฿{pizza.price}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 min-h-[2.25rem] text-xs text-stone-500">
                        {pizza.description || '-'}
                      </p>

                      <div className="mt-4 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleAvailability(pizza)}
                          className={`flex-1 rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
                            pizza.isAvailable
                              ? 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {pizza.isAvailable ? 'กดปิดขาย' : 'กดเปิดขาย'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPizza(pizza);
                            setMenuModalOpen(true);
                          }}
                          className="rounded-xl border border-stone-200 p-2 text-stone-600 hover:bg-stone-50 cursor-pointer"
                          aria-label="แก้ไขเมนู"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePizza(pizza)}
                          className="rounded-xl border border-stone-200 p-2 text-stone-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          aria-label="ลบเมนู"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

      {menuModalOpen && (
        <MenuFormModal
          initialPizza={editingPizza}
          onClose={() => setMenuModalOpen(false)}
          onSaved={() => {
            void fetchPizzas().then(setPizzas);
          }}
        />
      )}
    </div>
  );
}
