'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LogIn,
  LogOut,
  MapPin,
  Minus,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  ApiError,
  createOrder,
  customerLogout,
  fetchCustomerMe,
  fetchPizzas,
  fetchShopStatus,
  resolveImageUrl,
} from '@/lib/api';
import { getSocket } from '@/lib/socket';
import {
  type CartItem,
  CRUST_LABELS,
  type CrustType,
  type CustomerUser,
  type DeliveryType,
  type Pizza,
  type ShopSetting,
} from '@/types/pizza';
import { PizzaOptionModal } from './PizzaOptionModal';

export function PizzaStorefront() {
  const router = useRouter();
  const [pizzas, setPizzas] = useState<Pizza[]>([]);
  const [shop, setShop] = useState<ShopSetting>({
    id: 1,
    isShopOpen: true,
    closedMessage: null,
    extraCheesePrice: 20,
    defaultPizzaPrice: 180,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPizza, setSelectedPizza] = useState<Pizza | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // Customer Auth state
  const [currentUser, setCurrentUser] = useState<CustomerUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Checkout form
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('PICKUP');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Quick order lookup
  const [trackCode, setTrackCode] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [menuData, shopData, authData] = await Promise.all([
        fetchPizzas(),
        fetchShopStatus(),
        fetchCustomerMe().catch(() => ({ authenticated: false, user: null })),
      ]);
      setPizzas(menuData);
      setShop(shopData);
      if (authData.authenticated && authData.user) {
        const user = authData.user;
        setCurrentUser(user);
        setCustomerName((prev) => prev || user.name);
        setCustomerPhone((prev) => prev || user.phone || '');
        setDeliveryAddress((prev) => prev || user.defaultAddress || '');
      } else {
        setCurrentUser(null);
      }
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลร้านได้',
      );
    } finally {
      setLoading(false);
      setAuthLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const socket = getSocket();
    const onMenuUpdated = () => {
      void fetchPizzas().then(setPizzas).catch(() => {});
    };
    const onShopUpdated = (updated: ShopSetting) => {
      setShop(updated);
    };

    socket.on('menu:updated', onMenuUpdated);
    socket.on('shop:status_updated', onShopUpdated);

    return () => {
      socket.off('menu:updated', onMenuUpdated);
      socket.off('shop:status_updated', onShopUpdated);
    };
  }, [loadData]);

  const extraCheesePrice = shop.extraCheesePrice ?? 20;

  const handleAddToCart = (entry: {
    pizza: Pizza;
    crustType: CrustType;
    extraCheese: boolean;
    quantity: number;
    itemNote: string;
  }) => {
    const key = `${entry.pizza.id}:${entry.crustType}:${entry.extraCheese ? 'cheese' : 'plain'}:${entry.itemNote}`;
    setCart((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, quantity: i.quantity + entry.quantity } : i,
        );
      }
      return [...prev, { key, ...entry }];
    });
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const removeCartItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const totalPrice = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum +
          (item.pizza.price + (item.extraCheese ? extraCheesePrice : 0)) *
            item.quantity,
        0,
      ),
    [cart, extraCheesePrice],
  );

  const handleSelectPizza = (pizza: Pizza) => {
    if (!currentUser) {
      router.push('/login?redirect=/');
      return;
    }
    setSelectedPizza(pizza);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await customerLogout();
      setCurrentUser(null);
      setCart([]);
      setMobileCartOpen(false);
      setCustomerName('');
      setCustomerPhone('');
      setDeliveryAddress('');
    } finally {
      setLoggingOut(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (!currentUser) {
      router.push('/login?redirect=/');
      return;
    }

    if (!shop.isShopOpen) {
      setCheckoutError('ขณะนี้ร้านปิดรับออเดอร์ชั่วคราว');
      return;
    }
    if (cart.length === 0) {
      setCheckoutError('กรุณาเลือกพิซซ่าอย่างน้อย 1 ถาด');
      return;
    }
    if (deliveryType === 'DELIVERY' && !deliveryAddress.trim()) {
      setCheckoutError('กรุณากรอกที่อยู่สำหรับจัดส่ง');
      return;
    }

    setSubmitting(true);
    try {
      const order = await createOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryType,
        deliveryAddress:
          deliveryType === 'DELIVERY' ? deliveryAddress.trim() : null,
        note: orderNote.trim() || null,
        items: cart.map((item) => ({
          pizzaId: item.pizza.id,
          crustType: item.crustType,
          extraCheese: item.extraCheese,
          quantity: item.quantity,
          itemNote: item.itemNote || null,
        })),
      });
      setCart([]);
      setMobileCartOpen(false);
      router.push(`/orders/${order.orderCode}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setCurrentUser(null);
        router.push('/login?redirect=/');
        return;
      }
      setCheckoutError(
        err instanceof Error ? err.message : 'ไม่สามารถสั่งซื้อได้',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = trackCode.trim();
    if (cleaned) {
      router.push(`/orders/${encodeURIComponent(cleaned)}`);
    }
  };

  const cartPanel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-orange-600" />
          <h2 className="text-lg font-bold text-stone-900">
            ตะกร้าของคุณ ({totalItems})
          </h2>
        </div>
        {mobileCartOpen && (
          <button
            type="button"
            onClick={() => setMobileCartOpen(false)}
            className="rounded-full p-1.5 text-stone-500 hover:bg-stone-100 lg:hidden cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {authLoaded && !currentUser ? (
          <div className="rounded-2xl border border-dashed border-orange-200 bg-orange-50/50 px-4 py-8 text-center">
            <p className="text-sm font-bold text-stone-800">
              เข้าสู่ระบบเพื่อสั่งพิซซ่า
            </p>
            <p className="mt-1 text-xs text-stone-500">
              คุณสามารถดูเมนูทั้งหมดได้ทันที และเข้าสู่ระบบเมื่อต้องการสั่งซื้อ
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/login?redirect=/"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-orange-600 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-orange-700"
              >
                <LogIn className="h-4 w-4" />
                เข้าสู่ระบบ
              </Link>
              <Link
                href="/register?redirect=/"
                className="inline-flex w-full items-center justify-center rounded-xl border border-stone-200 bg-white py-2.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
              >
                สมัครสมาชิกใหม่
              </Link>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-200 py-10 text-center text-sm text-stone-400">
            ยังไม่มีพิซซ่าในตะกร้า
            <br />
            กดเลือกเมนูที่ชอบได้เลยครับ 🍕
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {cart.map((item) => {
                const itemTotal =
                  (item.pizza.price +
                    (item.extraCheese ? extraCheesePrice : 0)) *
                  item.quantity;
                return (
                  <div
                    key={item.key}
                    className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-stone-900">
                          {item.pizza.name}
                        </p>
                        <p className="text-xs text-stone-500">
                          {CRUST_LABELS[item.crustType]}
                          {item.extraCheese
                            ? ` • เพิ่มชีส (+฿${extraCheesePrice})`
                            : ''}
                        </p>
                        {item.itemNote && (
                          <p className="mt-0.5 text-xs text-orange-700">
                            หมายเหตุ: {item.itemNote}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCartItem(item.key)}
                        className="text-stone-400 hover:text-red-500 cursor-pointer"
                        aria-label="ลบรายการ"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-stone-100 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-7 text-center text-sm font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-stone-100 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="font-bold text-orange-600">
                        ฿{itemTotal}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleCheckout} className="space-y-3 pt-2 border-t border-stone-200">
              <p className="text-sm font-bold text-stone-800">
                ข้อมูลการรับสินค้า (จ่ายเงินปลายทาง / หน้าร้าน)
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeliveryType('PICKUP')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border-2 py-2.5 text-xs font-semibold transition cursor-pointer ${
                    deliveryType === 'PICKUP'
                      ? 'border-orange-500 bg-orange-50 text-orange-700'
                      : 'border-stone-200 text-stone-600'
                  }`}
                >
                  <Store className="h-4 w-4" />
                  รับหน้าร้าน
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryType('DELIVERY')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border-2 py-2.5 text-xs font-semibold transition cursor-pointer ${
                    deliveryType === 'DELIVERY'
                      ? 'border-orange-500 bg-orange-50 text-orange-700'
                      : 'border-stone-200 text-stone-600'
                  }`}
                >
                  <Truck className="h-4 w-4" />
                  จัดส่งถึงที่
                </button>
              </div>

              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="ชื่อผู้สั่ง *"
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
              />
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="เบอร์โทรศัพท์ติดต่อ *"
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
              />

              {deliveryType === 'DELIVERY' && (
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-stone-400" />
                  <textarea
                    required
                    rows={2}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="ที่อยู่จัดส่ง / จุดสังเกต *"
                    className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-orange-500"
                  />
                </div>
              )}

              <input
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="หมายเหตุถึงร้าน (ถ้ามี)"
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
              />

              {checkoutError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                  {checkoutError}
                </p>
              )}

              <div className="flex items-center justify-between pt-1 text-base font-bold text-stone-900">
                <span>ยอดรวมทั้งหมด</span>
                <span className="text-xl text-orange-600">฿{totalPrice}</span>
              </div>

              <button
                type="submit"
                disabled={submitting || !shop.isShopOpen}
                className="w-full rounded-xl bg-orange-600 py-3.5 text-sm font-bold text-white shadow-md hover:bg-orange-700 disabled:bg-stone-300 transition cursor-pointer"
              >
                {submitting
                  ? 'กำลังส่งออเดอร์...'
                  : !shop.isShopOpen
                    ? 'ร้านปิดรับออเดอร์ชั่วคราว'
                    : `ยืนยันสั่งพิซซ่า • ฿${totalPrice}`}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen pb-24 lg:pb-10">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-orange-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="Pizza Khaoyai"
              className="h-11 w-11 rounded-full object-cover shadow-sm ring-1 ring-orange-200"
            />
            <div>
              <h1 className="text-lg font-bold leading-tight text-stone-900">
                Pizza khaoyai
              </h1>
              <div className="flex items-center gap-1.5 text-xs">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    shop.isShopOpen ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                <span
                  className={
                    shop.isShopOpen
                      ? 'font-medium text-emerald-700'
                      : 'font-medium text-red-600'
                  }
                >
                  {shop.isShopOpen ? 'เปิดรับออเดอร์' : 'ปิดรับออเดอร์ชั่วคราว'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <form onSubmit={handleTrackOrder} className="hidden sm:flex items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                <input
                  type="text"
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  placeholder="เช็กสถานะ (เช่น PZ-...)"
                  className="w-48 rounded-xl border border-stone-200 bg-stone-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-orange-500 focus:bg-white"
                />
              </div>
            </form>

            {authLoaded &&
              (currentUser ? (
                <div className="flex items-center gap-2">
                  <Link
                    href="/my-orders"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                  >
                    <ReceiptText className="h-3.5 w-3.5" />
                    <span>ออเดอร์ของฉัน</span>
                  </Link>
                  <div className="hidden items-center gap-1.5 rounded-xl bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 md:flex">
                    <UserIcon className="h-3.5 w-3.5" />
                    <span className="max-w-[120px] truncate">
                      {currentUser.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={loggingOut}
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">ออกจากระบบ</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Link
                    href="/login?redirect=/"
                    className="inline-flex items-center gap-1 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    เข้าสู่ระบบ
                  </Link>
                  <Link
                    href="/register?redirect=/"
                    className="hidden rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100 sm:inline-flex"
                  >
                    สมัครสมาชิก
                  </Link>
                </div>
              ))}
          </div>
        </div>
      </header>

      {/* Shop Closed Banner */}
      {!shop.isShopOpen && (
        <div className="bg-red-600 px-4 py-2.5 text-center text-sm font-medium text-white">
          {shop.closedMessage || 'ขณะนี้ร้านปิดรับออเดอร์ชั่วคราว ขออภัยในความไม่สะดวกครับ'}
        </div>
      )}

      {/* Hero Banner & Shop Info */}
      <section className="mx-auto max-w-7xl space-y-4 px-4 pt-6 sm:px-6">
        <div className="overflow-hidden rounded-3xl border border-stone-200 bg-stone-950 shadow-lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/banner.png?v=2"
            alt="Pizza Khaoyai — โทร 091-8285052 (นิว) | LINE: sirimon2425"
            className="block h-auto w-full object-contain"
          />
        </div>

        <div className="rounded-3xl bg-gradient-to-r from-orange-600 to-amber-500 p-6 text-white shadow-lg">
          <p className="text-xs font-semibold uppercase tracking-wider text-orange-100">
            อบสดใหม่ทุกถาด • จ่ายเงินหน้าร้าน / ปลายทาง
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold">
            เลือกหน้าพิซซ่าที่ชอบได้เลย!
          </h2>
          <p className="mt-2 text-sm text-orange-50">
            ขนาดเดียว <strong>฿{shop.defaultPizzaPrice}</strong> เท่ากันทั้ง{' '}
            <strong>แป้งนุ่ม</strong> และ <strong>แป้งกรอบ</strong> • เพิ่มชีสเยิ้มๆ{' '}
            <strong>+฿{extraCheesePrice}</strong> ทุกเมนู
          </p>
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto mt-6 grid max-w-7xl grid-cols-1 gap-6 px-4 sm:px-6 lg:grid-cols-[1fr_380px]">
        {/* Menu Grid */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-bold text-stone-900">
              เมนูทั้งหมด ({pizzas.length})
            </h3>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-72 animate-pulse rounded-3xl bg-stone-200/70"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
              {error}
            </div>
          ) : pizzas.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
              <p className="text-4xl">🍕</p>
              <p className="mt-3 font-semibold text-stone-700">
                ยังไม่มีเมนูในระบบ
              </p>
              <p className="mt-1 text-sm text-stone-500">
                กรุณารอสักครู่ ทางร้านกำลังเตรียมรายการเมนูครับ
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {pizzas.map((pizza) => {
                const imgSrc = resolveImageUrl(pizza.imageUrl);
                const disabled = !pizza.isAvailable || !shop.isShopOpen;
                return (
                  <div
                    key={pizza.id}
                    className={`group overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs transition hover:shadow-md ${
                      !pizza.isAvailable ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="relative h-44 w-full overflow-hidden bg-gradient-to-br from-orange-100 to-amber-50">
                      {imgSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgSrc}
                          alt={pizza.name}
                          className={`h-full w-full object-cover transition duration-300 group-hover:scale-105 ${
                            !pizza.isAvailable ? 'grayscale' : ''
                          }`}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-5xl">
                          🍕
                        </div>
                      )}

                      {!pizza.isAvailable && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                          <span className="rounded-full bg-white px-4 py-1 text-xs font-bold text-stone-900">
                            หมดชั่วคราว
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-bold text-stone-900">
                          {pizza.name}
                        </h4>
                        <span className="shrink-0 font-bold text-orange-600">
                          ฿{pizza.price}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-xs text-stone-500">
                        {pizza.description || 'พิซซ่าอบร้อน เลือกแป้งนุ่มหรือแป้งกรอบได้'}
                      </p>

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSelectPizza(pizza)}
                        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-orange-600 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:bg-stone-200 disabled:text-stone-500 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                        {!pizza.isAvailable
                          ? 'หมดชั่วคราว'
                          : !shop.isShopOpen
                            ? 'ร้านปิด'
                            : 'เลือกแป้ง / สั่งเลย'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Sticky Cart Sidebar */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
            {cartPanel}
          </div>
        </aside>
      </main>

      {/* Mobile / iPad Sticky Bottom Cart Bar */}
      {totalItems > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-orange-100 bg-white/95 p-3 shadow-lg backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="mx-auto flex w-full max-w-xl items-center justify-between rounded-2xl bg-orange-600 px-5 py-3.5 text-white shadow-md active:scale-[0.99] cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-sm font-bold">
                {totalItems}
              </span>
              <span className="font-bold">ดูตะกร้า & สั่งซื้อ</span>
            </div>
            <span className="text-lg font-bold">฿{totalPrice}</span>
          </button>
        </div>
      )}

      {/* Mobile Cart Slide-up Drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-xs lg:hidden">
          <div className="h-[88vh] w-full overflow-hidden rounded-t-3xl bg-white shadow-2xl">
            {cartPanel}
          </div>
        </div>
      )}

      {/* Pizza Option Modal */}
      {selectedPizza && (
        <PizzaOptionModal
          pizza={selectedPizza}
          extraCheesePrice={extraCheesePrice}
          onClose={() => setSelectedPizza(null)}
          onAdd={handleAddToCart}
        />
      )}
    </div>
  );
}
