export type CrustType = 'SOFT' | 'CRISPY';
export type DeliveryType = 'PICKUP' | 'DELIVERY';
export type MenuCategory = 'PIZZA' | 'SIDE' | 'DRINK';
export type OrderStatus =
  | 'PENDING'
  | 'PREPARING'
  | 'READY'
  | 'DELIVERING'
  | 'COMPLETED'
  | 'CANCELLED';

export interface Pizza {
  id: number;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  category: MenuCategory;
  isAvailable: boolean;
  sortOrder: number;
}

export interface ShopSetting {
  id: number;
  isShopOpen: boolean;
  closedMessage: string | null;
  extraCheesePrice: number;
  defaultPizzaPrice: number;
}

export interface CartItem {
  key: string;
  pizza: Pizza;
  crustType: CrustType;
  extraCheese: boolean;
  quantity: number;
  itemNote: string;
}

export interface OrderItem {
  id: number;
  pizzaId: number | null;
  pizzaNameSnapshot: string;
  crustType: CrustType;
  extraCheese: boolean;
  extraCheesePriceSnapshot: number;
  unitPriceSnapshot: number;
  quantity: number;
  subtotal: number;
  itemNote: string | null;
}

export interface Order {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  deliveryType: DeliveryType;
  deliveryAddress: string | null;
  note: string | null;
  status: OrderStatus;
  totalPrice: number;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomerUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  defaultAddress: string | null;
  role: 'CUSTOMER' | 'ADMIN';
}

export interface CustomerAuthResponse {
  authenticated: boolean;
  user: CustomerUser | null;
}

export interface AdminOrdersResponse {
  summary: {
    todayOrders: number;
    todayRevenue: number;
    pendingCount: number;
  };
  orders: Order[];
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'รอรับออเดอร์',
  PREPARING: 'กำลังอบพิซซ่า',
  READY: 'พร้อมรับที่ร้าน',
  DELIVERING: 'กำลังจัดส่ง',
  COMPLETED: 'เสร็จสิ้น',
  CANCELLED: 'ยกเลิกแล้ว',
};

export const CRUST_LABELS: Record<CrustType, string> = {
  SOFT: 'แป้งนุ่ม',
  CRISPY: 'แป้งกรอบ',
};
